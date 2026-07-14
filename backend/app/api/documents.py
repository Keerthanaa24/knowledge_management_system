import os
import asyncio
import shutil
import subprocess
import threading
import uuid
from datetime import datetime, timezone
from typing import List, Optional
import re
from ..services.text_extractor import extract_text_fast
from sqlalchemy import distinct
from ..models.folder import Folder
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import StreamingResponse
from fastapi.responses import FileResponse, RedirectResponse
from pydantic import BaseModel
from sqlalchemy import create_engine, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Session
from ..services.llm_analyzer import analyze_document_text
from ..services.text_extractor import extract_text
import tempfile
from ..config import settings
from ..database import get_db
from ..models.document import Document, DocumentVersion
from ..models.user import User
from ..schemas.document import ClientStats, DocumentOut, VersionOut
from ..services.document_indexer import index_document
from ..services.minio_client import get_file_path, save_upload_file, download_to_temp  # updated
from ..utils.security import get_current_user
from ..models.activity_log import ActivityLog
from ..models.milestone_alert import MilestoneAlert

# ── Configuration ──────────────────────────────────
LIBREOFFICE_PATH = r"C:\Program Files\LibreOffice\program\soffice.exe"
UPLOAD_DIR = "uploads"
PREVIEW_DIR = os.path.join(UPLOAD_DIR, "previews")
os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)

# Synchronous engine for background tasks
SYNC_DATABASE_URL = re.sub(r"(\?|\&)ssl=require", "",
                           settings.database_url).replace("+asyncpg", "+psycopg2")
sync_engine = create_engine(SYNC_DATABASE_URL)

router = APIRouter(prefix="/documents", tags=["Documents"])


class RevertRequest(BaseModel):
    version_id: int


class TreeNodeOut(BaseModel):
    name: str
    children: list["TreeNodeOut"] = []


@router.get("/my-folders", response_model=List[TreeNodeOut])
async def list_my_folders(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    stmt = (
        select(Document.client, Document.sub_folder)
        .where(
            Document.archived == False,
            Document.uploaded_by == current_user.employee_id,
        )
        .distinct()
    )
    result = await db.execute(stmt)
    rows = result.all()

    # Build tree from client + sub_folder paths
    tree: dict[str, set[str]] = {}
    for client, sub in rows:
        tree.setdefault(client, set()).add(sub if sub else "")

    output: list[TreeNodeOut] = []
    for client, paths in tree.items():
        root = TreeNodeOut(name=client, children=[])
        for path in sorted(paths):
            if not path:
                continue
            parts = path.split("/")
            current = root.children
            for i, part in enumerate(parts):
                existing = next((c for c in current if c.name == part), None)
                if existing:
                    current = existing.children
                else:
                    new_node = TreeNodeOut(name=part, children=[])
                    current.append(new_node)
                    current = new_node.children
        output.append(root)
    return output

# ── Helpers ────────────────────────────────────────


async def check_milestones(db: AsyncSession, employee_id: str):
    # Count total uploads for this user (non-archived)
    count = (await db.execute(
        select(func.count(Document.id))
        .where(Document.uploaded_by == employee_id, Document.archived == False)
    )).scalar() or 0

    points = count * 50
    thresholds = [1000, 2500, 5000, 7500, 10000]  # etc.

    for threshold in thresholds:
        if points >= threshold:
            # Check if an unacknowledged milestone for this user and threshold already exists
            existing = (await db.execute(
                select(MilestoneAlert).where(
                    MilestoneAlert.user_id == employee_id,
                    MilestoneAlert.points_threshold == threshold,
                    MilestoneAlert.acknowledged == False
                )
            )).scalar_one_or_none()

            if not existing:
                new_alert = MilestoneAlert(
                    user_id=employee_id,
                    points_threshold=threshold
                )
                db.add(new_alert)
    await db.commit()


async def get_user_name(db: AsyncSession, employee_id: str) -> Optional[str]:
    if not employee_id:
        return None
    result = await db.execute(select(User).where(User.employee_id == employee_id))
    user = result.scalar_one_or_none()
    return user.name if user else None


def convert_doc_to_out(doc: Document, uploader_name: Optional[str] = None) -> DocumentOut:
    return DocumentOut(
        id=str(doc.id),
        title=doc.title,
        description=doc.description,
        category=doc.category,
        tags=doc.tags.split(",") if doc.tags else [],
        client=doc.client,
        module=doc.module,
        activity=doc.activity,
        subActivity=doc.sub_activity,
        fileName=doc.file_name,
        fileType=doc.file_type,
        size=doc.size,
        uploadedBy=doc.uploaded_by,
        uploadedByName=uploader_name,
        createdAt=doc.created_at.replace(tzinfo=timezone.utc).isoformat(),
        updatedAt=doc.updated_at.replace(
            tzinfo=timezone.utc).isoformat() if doc.updated_at else None,
        currentVersion=doc.current_version,
        versions=[],
        archived=doc.archived,
        subFolder=doc.sub_folder,
    )


def convert_to_pdf(input_path: str) -> str:
    """Convert a document to PDF using LibreOffice headless."""
    subprocess.run(
        [LIBREOFFICE_PATH, "--headless", "--convert-to",
            "pdf", "--outdir", PREVIEW_DIR, input_path],
        check=True, timeout=60,
    )
    base = os.path.splitext(os.path.basename(input_path))[0]
    return os.path.join(PREVIEW_DIR, f"{base}.pdf")


def _save_file_sync(unique_name: str, file_content: bytes):
    """Write the uploaded file to disk – called from a background thread."""
    file_path = os.path.join(UPLOAD_DIR, unique_name)
    with open(file_path, "wb") as f:
        f.write(file_content)


def _generate_preview_sync(doc_id: int, storage_key: str, file_type: str):
    """Download original from MinIO, convert to PDF, upload preview to MinIO."""
    from ..services.minio_client import download_to_temp, save_upload_file, get_minio_client
    tmp_original = None
    try:
        # Download original to temp file
        tmp_original = download_to_temp(storage_key)
        if not tmp_original or not os.path.exists(tmp_original):
            return

        ext = file_type.lower()
        if ext in ("pdf", "jpg", "jpeg", "png", "gif", "bmp"):
            # Already viewable – just upload a copy as preview
            preview_key = f"preview_{uuid.uuid4().hex}.{ext}"
            save_upload_file(tmp_original, preview_key)
        else:
            # Convert to PDF using LibreOffice
            pdf_path = convert_to_pdf(tmp_original)
            if not pdf_path:
                return
            preview_key = f"preview_{uuid.uuid4().hex}.pdf"
            save_upload_file(pdf_path, preview_key)
            os.unlink(pdf_path)

        # Update document record with preview_key
        with Session(sync_engine) as db:
            doc = db.get(Document, doc_id)
            if doc:
                doc.preview_key = preview_key
                db.commit()
    except Exception as e:
        print(f"Preview generation failed for doc {doc_id}: {e}")
    finally:
        if tmp_original and os.path.exists(tmp_original):
            os.unlink(tmp_original)


def _index_document_sync(doc_id: int):
    """Index the document using a synchronous DB session."""
    from ..services.document_indexer import index_document_sync
    with Session(sync_engine) as db:
        index_document_sync(db, doc_id)


# ── New helper: ensure the folder chain exists and return the deepest folder's ID ──
async def ensure_folder_chain(
    db: AsyncSession,
    client_name: str,
    sub_folder_path: Optional[str]
) -> Optional[int]:
    client_folder = (await db.execute(
        select(Folder).where(Folder.path == client_name)
    )).scalar_one_or_none()

    if not client_folder:
        client_folder = Folder(
            name=client_name,
            client_name=client_name,
            parent_id=None,
            path=client_name
        )
        db.add(client_folder)
        await db.flush()

    if not sub_folder_path:
        return client_folder.id

    parts = sub_folder_path.strip("/").split("/")
    current_parent_id = client_folder.id
    current_path = client_name

    for part in parts:
        current_path = f"{current_path}/{part}"
        existing = (await db.execute(
            select(Folder).where(Folder.path == current_path)
        )).scalar_one_or_none()

        if not existing:
            new_folder = Folder(
                name=part,
                client_name=client_name,
                parent_id=current_parent_id,
                path=current_path
            )
            db.add(new_folder)
            await db.flush()
            current_parent_id = new_folder.id
        else:
            current_parent_id = existing.id

    return current_parent_id


# ── API Endpoints ──────────────────────────────────
@router.get("/clients", response_model=List[ClientStats])
async def list_clients(db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Document.client, func.count(Document.id))
        .where(Document.archived == False)
        .group_by(Document.client)
    )
    doc_counts = {row[0]: row[1] for row in result.all()}

    folder_result = await db.execute(select(distinct(Folder.client_name)))
    folder_clients = [row[0] for row in folder_result.all()]

    stats = []
    for name in folder_clients:
        count = doc_counts.get(name, 0)
        stats.append(ClientStats(name=name, count=count))
    for name, count in doc_counts.items():
        if name not in folder_clients:
            stats.append(ClientStats(name=name, count=count))

    nordia = next((s for s in stats if s.name == "Nordia"), None)
    others = sorted([s for s in stats if s.name != "Nordia"],
                    key=lambda x: x.name.lower())
    if nordia:
        return [nordia] + others
    return others


@router.get("/my-clients", response_model=List[ClientStats])
async def list_my_clients(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Document.client, func.count(Document.id))
        .where(
            Document.archived == False,
            Document.uploaded_by == current_user.employee_id,
        )
        .group_by(Document.client)
    )
    rows = result.all()
    return [ClientStats(name=row[0], count=row[1]) for row in rows]


@router.get("/", response_model=List[DocumentOut])
async def list_documents(
    client: Optional[str] = Query(None),
    subFolder: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    module: Optional[str] = Query(None),
    activity: Optional[str] = Query(None),
    subActivity: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    page: int = 1,
    per_page: int = 8,
    db: AsyncSession = Depends(get_db),
    uploaded_by: Optional[str] = Query(None),
):
    query = select(Document).where(Document.archived == False)
    if client:
        query = query.where(Document.client == client)
    if subFolder:
        query = query.where(Document.sub_folder == subFolder)
    if category:
        query = query.where(Document.category == category)
    if module:
        query = query.where(Document.module == module)
    if activity:
        query = query.where(Document.activity == activity)
    if uploaded_by:
        query = query.where(Document.uploaded_by == uploaded_by)
    if subActivity:
        query = query.where(Document.sub_activity == subActivity)
    if search:
        term = f"%{search}%"
        query = query.where(or_(
            Document.title.ilike(term),
            Document.description.ilike(term),
            Document.tags.ilike(term)
        ))
    query = query.order_by(Document.updated_at.desc()).offset(
        (page-1)*per_page).limit(per_page)
    result = await db.execute(query)
    docs = result.scalars().all()
    out_docs = []
    for d in docs:
        name = await get_user_name(db, d.uploaded_by)
        out_docs.append(convert_doc_to_out(d, name))
    return out_docs


@router.get("/archived", response_model=List[DocumentOut])
async def list_archived_documents(db: AsyncSession = Depends(get_db)):
    query = select(Document).where(Document.archived ==
                                   True).order_by(Document.updated_at.desc())
    result = await db.execute(query)
    docs = result.scalars().all()
    out_docs = []
    for d in docs:
        name = await get_user_name(db, d.uploaded_by)
        out_docs.append(convert_doc_to_out(d, name))
    return out_docs


async def _upload_to_minio(temp_path: str, storage_key: str):
    """Upload a local temp file to MinIO, then delete the temp file."""
    await asyncio.to_thread(save_upload_file, temp_path, storage_key)
    try:
        os.remove(temp_path)
    except OSError:
        pass


@router.get("/{doc_id}", response_model=DocumentOut)
async def get_document(
    doc_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    doc = await db.get(Document, doc_id)
    if not doc:
        raise HTTPException(404, "Document not found")

    # Log viewed action
    if user:
        log = ActivityLog(
            document_id=doc_id,
            user_id=user.employee_id,
            action="viewed",
            description=f"Document '{doc.title}' viewed."
        )
        db.add(log)
        await db.commit()
        # ❌ REMOVED the erroneous call to check_milestones here

    versions = (await db.execute(
        select(DocumentVersion)
        .where(DocumentVersion.document_id == doc_id)
        .order_by(DocumentVersion.created_at.asc())
    )).scalars().all()
    uploader_name = await get_user_name(db, doc.uploaded_by)
    out = convert_doc_to_out(doc, uploader_name)
    out.versions = [VersionOut(
        id=str(v.id), version=v.version,
        date=v.created_at.replace(tzinfo=timezone.utc).strftime("%Y-%m-%d"),
        author=v.author, notes=v.notes,
    ) for v in versions]
    return out


@router.post("/", response_model=DocumentOut)
async def create_document(
    file: UploadFile = File(...),
    title: str = Form(...),
    description: str = Form(""),
    category: str = Form("General"),
    tags: str = Form(""),
    client: str = Form(...),
    module: Optional[str] = Form(None),
    activity: Optional[str] = Form(None),
    subActivity: Optional[str] = Form(None),
    subFolder: Optional[str] = Form(None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    folder_id = await ensure_folder_chain(db, client, subFolder)

    file_content = await file.read()
    file_size = len(file_content)
    ext = file.filename.split(".")[-1].lower() if "." in file.filename else ""
    unique_name = f"{uuid.uuid4().hex}.{ext}"

    # Save to a temporary local file, then upload to MinIO asynchronously
    temp_path = os.path.join(UPLOAD_DIR, unique_name)
    with open(temp_path, "wb") as f:
        f.write(file_content)

    # Upload to MinIO in the background (non‑blocking)
    asyncio.create_task(_upload_to_minio(temp_path, unique_name))

    now = datetime.now(timezone.utc)
    uploaded_by = user.employee_id if user and user.employee_id else "unknown"

    doc = Document(
        title=title,
        description=description,
        category=category,
        tags=tags,
        client=client,
        module=module,
        activity=activity,
        sub_activity=subActivity,
        file_name=file.filename,
        file_type=ext,
        size=f"{file_size / (1024*1024):.2f} MB",
        uploaded_by=uploaded_by,
        current_version="v1.0",
        sub_folder=subFolder,
        folder_id=folder_id,
        storage_key=unique_name,
        preview_key=None,
        created_at=now,
        updated_at=now,
    )
    db.add(doc)
    await db.commit()
    await db.refresh(doc)

    ver = DocumentVersion(
        document_id=doc.id,
        version="v1.0",
        notes="Initial upload",
        author=uploaded_by,
        created_at=now,
        storage_key=unique_name,
    )
    db.add(ver)
    await db.commit()

    # Log uploaded
    log = ActivityLog(
        document_id=doc.id,
        user_id=uploaded_by,
        action="uploaded",
        description=f"Document '{doc.title}' uploaded."
    )
    db.add(log)
    await db.commit()

    # ✅ Check milestones for the uploader
    await check_milestones(db, uploaded_by)

    # Background preview + indexing (pure threads, no asyncio)
    threading.Thread(target=_generate_preview_sync, args=(
        doc.id, unique_name, ext), daemon=True).start()
    threading.Thread(target=_index_document_sync,
                     args=(doc.id,), daemon=True).start()

    uploader_name = await get_user_name(db, uploaded_by)
    return convert_doc_to_out(doc, uploader_name)


@router.get("/{doc_id}/download")
async def download_document(doc_id: int, db: AsyncSession = Depends(get_db)):
    doc = await db.get(Document, doc_id)
    if not doc or not doc.storage_key:
        raise HTTPException(404, "Document not found")

    from ..services.minio_client import get_object_stream
    try:
        file_stream, content_type, filename = get_object_stream(
            doc.storage_key)
        return StreamingResponse(
            file_stream,
            media_type=content_type,
            headers={
                "Content-Disposition": f"attachment; filename={doc.file_name}"
            }
        )
    except Exception as e:
        raise HTTPException(500, f"Download failed: {str(e)}")


@router.get("/{doc_id}/preview")
async def preview_document(doc_id: int, db: AsyncSession = Depends(get_db)):
    doc = await db.get(Document, doc_id)
    if not doc or not doc.preview_key:
        raise HTTPException(
            404, "Preview not available – it's still being generated")

    from ..services.minio_client import get_object_stream
    try:
        file_stream, content_type, filename = get_object_stream(
            doc.preview_key)
        return StreamingResponse(
            file_stream,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f"inline; filename=preview_{doc.id}.pdf"
            }
        )
    except Exception as e:
        raise HTTPException(500, f"Preview failed: {str(e)}")


@router.post("/analyze")
async def analyze_document(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
):
    suffix = os.path.splitext(file.filename)[1] if file.filename else ""
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        content = await file.read()
        tmp.write(content)
        tmp_path = tmp.name

    try:
        file_ext = os.path.splitext(file.filename)[1].lstrip(
            ".").lower() if file.filename else ""
        # 👇 Use fast extraction (no OCR, first 2 pages) for instant autofill
        extracted_text = await asyncio.to_thread(extract_text_fast, tmp_path, file_ext)

        if not extracted_text or len(extracted_text) < 10:
            raise HTTPException(
                status_code=400,
                detail="Could not extract enough text from the document."
            )

        metadata = await analyze_document_text(extracted_text)
        return metadata
    finally:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)


@router.put("/{doc_id}", response_model=DocumentOut)
async def update_document(
    doc_id: int,
    title: Optional[str] = Form(None),
    description: Optional[str] = Form(None),
    category: Optional[str] = Form(None),
    tags: Optional[str] = Form(None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    doc = await db.get(Document, doc_id)
    if not doc:
        raise HTTPException(404, "Document not found")
    if user.role != "Admin" and doc.uploaded_by != user.employee_id:
        raise HTTPException(
            403, "Only the owner or admin can edit this document")

    if title is not None:
        doc.title = title
    if description is not None:
        doc.description = description
    if category is not None:
        doc.category = category
    if tags is not None:
        doc.tags = tags

    doc.updated_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(doc)

    uploader_name = await get_user_name(db, doc.uploaded_by)
    return convert_doc_to_out(doc, uploader_name)

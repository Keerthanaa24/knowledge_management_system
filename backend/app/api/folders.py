
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from pydantic import BaseModel
from typing import List, Optional
from ..database import get_db
from ..models.folder import Folder
from ..schemas.folder import FolderCreate, FolderOut
from ..utils.security import get_current_user
from ..models.user import User

router = APIRouter(
    prefix="/folders",
    tags=["Folders"],
    redirect_slashes=False
)


def build_tree(folders: List[Folder]) -> List[FolderOut]:
    """Build a folder tree using parent_id relationships."""
    # Create lookup of all nodes
    lookup = {}
    for f in folders:
        lookup[f.id] = FolderOut(
            id=f.id,
            name=f.name,
            path=f.path,
            children=[]
        )

    roots = []
    for f in folders:
        node = lookup[f.id]
        if f.parent_id is None:
            roots.append(node)
        else:
            parent = lookup.get(f.parent_id)
            if parent:
                parent.children.append(node)
            else:
                # orphan – attach to root to avoid losing it
                roots.append(node)
    return roots


# ── List tree (accepts both "" and "/") ──
@router.get("", response_model=List[FolderOut])
@router.get("/", response_model=List[FolderOut])
async def list_folder_tree(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user)
):
    result = await db.execute(select(Folder))
    folders = result.scalars().all()
    return build_tree(folders)


# ── Single folder creation (used for manual “New Folder” button) ──
@router.post("", response_model=FolderOut)
@router.post("/", response_model=FolderOut)
async def create_folder(
    payload: FolderCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user)
):
    if not payload.name.strip():
        raise HTTPException(status_code=400, detail="Folder name required")

    if payload.parent_path:
        parent = (await db.execute(
            select(Folder).where(Folder.path == payload.parent_path)
        )).scalar_one_or_none()
        if not parent:
            raise HTTPException(
                status_code=404, detail="Parent folder not found")
        client_name = parent.client_name
        full_path = f"{parent.path}/{payload.name}"
        parent_id = parent.id
    else:
        # Creating a top‑level client folder
        client_name = payload.name
        full_path = payload.name
        parent_id = None

    # Duplicate check
    existing = (await db.execute(
        select(Folder).where(Folder.path == full_path)
    )).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=400, detail="Folder already exists")

    folder = Folder(
        name=payload.name,
        client_name=client_name,
        parent_id=parent_id,
        path=full_path
    )
    db.add(folder)
    await db.commit()
    await db.refresh(folder)
    return FolderOut(id=folder.id, name=folder.name, path=folder.path, children=[])


# ── Bulk folder creation (used by bulk‑upload) ──
class BulkFolderCreate(BaseModel):
    client_name: str
    folders: List[FolderCreate]


@router.post("/bulk")
@router.post("/bulk/")
async def create_folders_bulk(
    payload: BulkFolderCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user)
):
    """Create multiple folders at once, always under the target client."""
    created = []

    # 1. Ensure the top‑level client folder exists
    client_folder = (await db.execute(
        select(Folder).where(Folder.path == payload.client_name)
    )).scalar_one_or_none()

    if not client_folder:
        client_folder = Folder(
            name=payload.client_name,
            client_name=payload.client_name,
            parent_id=None,
            path=payload.client_name
        )
        db.add(client_folder)
        await db.flush()

    # 2. Process each folder in the payload
    for folder in payload.folders:
        if not folder.name.strip():
            continue

        if folder.parent_path:
            # Sub‑folder inside an already existing path
            parent = (await db.execute(
                select(Folder).where(Folder.path == folder.parent_path)
            )).scalar_one_or_none()
            if not parent:
                raise HTTPException(
                    404, f"Parent folder '{folder.parent_path}' not found"
                )
            full_path = f"{parent.path}/{folder.name}"
            parent_id = parent.id
        else:
            # Attach directly to the client folder (the common case)
            parent_id = client_folder.id
            full_path = f"{client_folder.path}/{folder.name}"

        # Skip duplicates
        exists = (await db.execute(
            select(Folder).where(Folder.path == full_path)
        )).scalar_one_or_none()
        if exists:
            continue

        new_folder = Folder(
            name=folder.name,
            client_name=payload.client_name,
            parent_id=parent_id,
            path=full_path
        )
        db.add(new_folder)
        await db.flush()
        created.append(FolderOut(
            id=new_folder.id,
            name=new_folder.name,
            path=new_folder.path,
            children=[]
        ))

    await db.commit()
    return {"created": len(created), "folders": created}

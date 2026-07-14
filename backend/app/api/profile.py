from fastapi import APIRouter, Depends, UploadFile, File, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from ..database import get_db
from ..models.document import Document, DocumentVersion
from ..models.user import User
from ..models.activity_log import ActivityLog
from ..utils.security import get_current_user
from ..config import settings
import base64

router = APIRouter(prefix="/profile", tags=["Profile"])


@router.get("/")
async def get_profile(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Total uploads by this user (non‑archived)
    uploads_count = (
        await db.execute(
            select(func.count())
            .select_from(Document)
            .where(
                Document.uploaded_by == current_user.employee_id,
                Document.archived == False,
            )
        )
    ).scalar() or 0

    # Total versions across all documents of this user
    total_versions = (
        await db.execute(
            select(func.count(DocumentVersion.id))
            .join(Document, Document.id == DocumentVersion.document_id)
            .where(
                Document.uploaded_by == current_user.employee_id,
                Document.archived == False,
            )
        )
    ).scalar() or 0

    # Recent activity from ActivityLog (last 20)
    activity_result = await db.execute(
        select(ActivityLog)
        .where(ActivityLog.user_id == current_user.employee_id)
        .order_by(ActivityLog.created_at.desc())
        .limit(20)
    )
    activity_logs = activity_result.scalars().all()

    recent_activity = []
    for log in activity_logs:
        # Try to get document title
        doc = await db.get(Document, log.document_id)
        recent_activity.append({
            "id": str(log.id),
            "document_id": log.document_id,
            "title": doc.title if doc else "(Deleted)",
            "action": log.action,
            "description": log.description,
            "created_at": log.created_at.isoformat(),
        })

    return {
        "user": {
            "employee_id": current_user.employee_id,
            "name": current_user.name,
            "email": current_user.email,
            "phone": current_user.phone,
            "role": current_user.role,
            "profile_photo": current_user.profile_photo,
            "last_login": (
                current_user.last_login.isoformat()
                if current_user.last_login
                else None
            ),
        },
        "session_timeout_minutes": settings.access_token_expire_minutes,
        "stats": {
            "uploads": uploads_count,
            "versions": total_versions,
        },
        "recent_activity": recent_activity,
    }


@router.post("/photo")
async def upload_profile_photo(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Upload or update profile photo (stored as base64 data URL)."""
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=400, detail="Only image files are allowed")

    content = await file.read()

    # Limit to 2 MB
    if len(content) > 2 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image must be under 2 MB")

    base64_image = base64.b64encode(content).decode("utf-8")
    data_url = f"data:{file.content_type};base64,{base64_image}"

    current_user.profile_photo = data_url
    await db.commit()
    await db.refresh(current_user)

    return {"profile_photo": data_url, "message": "Profile photo updated"}

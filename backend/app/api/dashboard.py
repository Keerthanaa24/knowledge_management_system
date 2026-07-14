from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc
from ..database import get_db
from ..models.document import Document
from ..models.user import User
from ..utils.security import get_current_user
from ..models.activity_log import ActivityLog
from ..models.milestone_alert import MilestoneAlert
from fastapi import HTTPException

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/")
async def get_dashboard(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # ── Total documents ──
    total_query = select(func.count(Document.id)).where(
        Document.archived == False)
    total_count = (await db.execute(total_query)).scalar() or 0

    # ── My uploads ──
    my_uploads_count = (await db.execute(
        select(func.count(Document.id)).where(
            Document.archived == False,
            Document.uploaded_by == current_user.employee_id
        )
    )).scalar() or 0

    # ── Last upload time ──
    last_upload = (await db.execute(
        select(Document.updated_at)
        .where(Document.uploaded_by == current_user.employee_id, Document.archived == False)
        .order_by(Document.updated_at.desc())
        .limit(1)
    )).scalar()

    # ── Top 5 contributors ──
    top_rows = (await db.execute(
        select(Document.uploaded_by, func.count(Document.id).label("uploads"))
        .where(Document.archived == False)
        .group_by(Document.uploaded_by)
        .order_by(desc("uploads"))
        .limit(5)
    )).all()

    top_contributors = []
    for uploaded_by, uploads in top_rows:
        user = (await db.execute(select(User).where(User.employee_id == uploaded_by))).scalar_one_or_none()
        top_contributors.append({
            "employee_id": uploaded_by,
            "name": user.name if user else uploaded_by,
            "uploads": uploads,
            "points": uploads * 50,
        })
    while len(top_contributors) < 5:
        top_contributors.append({
            "employee_id": "N/A",
            "name": "Awaiting Contributor",
            "uploads": 0,
            "points": 0,
        })

    # ── Module distribution ──
    modules = [
        "SAP BASIS", "SAP Security & GRC", "SAP BTP & Cloud",
        "SAP Fiori", "SAP Automation"
    ]
# Single query to get counts per module
    result = await db.execute(
        select(Document.module, func.count(Document.id))
        .where(Document.archived == False, Document.module != None)
        .group_by(Document.module)
    )
    module_counts = {row[0]: row[1] for row in result.all()}

    module_dist = []
    for mod in modules:
        cnt = module_counts.get(mod, 0)
        percent = round((cnt / total_count) * 100) if total_count else 0
        module_dist.append({"name": mod, "count": cnt, "percent": percent})

    # ── Recent activity (NOW PULLED FROM ActivityLog) ──
    # Build base query: join ActivityLog with Document to get title
    base_activity_q = (
        select(
            ActivityLog.document_id.label("id"),
            Document.title.label("title"),
            ActivityLog.action.label("action"),
            ActivityLog.created_at.label("updated_at"),
            ActivityLog.user_id
        )
        .join(Document, ActivityLog.document_id == Document.id, isouter=True)
        .where(ActivityLog.action != "viewed")
        .order_by(ActivityLog.created_at.desc())
        .limit(10)
    )

    # Admin sees all activity; others see only their own
    if current_user.role != "Admin":
        base_activity_q = base_activity_q.where(
            ActivityLog.user_id == current_user.employee_id
        )

    result = await db.execute(base_activity_q)
    rows = result.all()

    activities = []
    for r in rows:
        # Fetch name of the user who triggered the action
        uploader = (await db.execute(
            select(User).where(User.employee_id == r.user_id)
        )).scalar_one_or_none()
        activities.append({
            "id": r.id,
            "title": r.title or "(Deleted)",
            "action": r.action,               # uploaded, updated, viewed
            "updated_at": r.updated_at.isoformat(),
            "uploaded_by": r.user_id,
            "uploaded_by_name": uploader.name if uploader else r.user_id,
        })

    # ── Recent uploads (unchanged) ──
    latest_docs = (await db.execute(
        select(Document).where(Document.archived == False)
        .order_by(Document.updated_at.desc()).limit(5)
    )).scalars().all()

    recent_uploads = []
    for d in latest_docs:
        uploader = (await db.execute(select(User).where(User.employee_id == d.uploaded_by))).scalar_one_or_none()
        uploader_name = uploader.name if uploader else d.uploaded_by
        module_name = d.module if d.module else "General"
        size_str = d.size if isinstance(d.size, str) and d.size else ""
        recent_uploads.append({
            "id": d.id,
            "title": d.title,
            "updated_at": d.updated_at.isoformat(),
            "uploaded_by": d.uploaded_by,
            "uploaded_by_name": uploader_name,
            "size": size_str,
            "module": module_name,
        })

    recent_briefs = recent_uploads

    return {
        "total_documents": total_count,
        "my_uploads": my_uploads_count,
        "last_upload": last_upload.isoformat() if last_upload else None,
        "top_contributors": top_contributors,
        "module_distribution": module_dist,
        "recent_activity": activities,
        "recent_uploads": recent_uploads,
        "recent_briefs": recent_briefs,
    }


@router.get("/milestones")
async def get_milestones(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Return unacknowledged milestone alerts (admin only)."""
    if current_user.role != "Admin":
        raise HTTPException(
            status_code=403, detail="Only admins can view milestones")

    alerts = (await db.execute(
        select(MilestoneAlert, User.name)
        .join(User, MilestoneAlert.user_id == User.employee_id)
        .where(MilestoneAlert.acknowledged == False)
        .order_by(MilestoneAlert.created_at.desc())
    )).all()

    return [
        {
            "id": alert.id,
            "user_id": alert.user_id,
            "user_name": name,
            "points_threshold": alert.points_threshold,
            "created_at": alert.created_at.isoformat()
        }
        for alert, name in alerts
    ]


@router.post("/milestones/{alert_id}/acknowledge")
async def acknowledge_milestone(
    alert_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if current_user.role != "Admin":
        raise HTTPException(
            status_code=403, detail="Only admins can acknowledge milestones")

    alert = await db.get(MilestoneAlert, alert_id)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.acknowledged = True
    await db.commit()
    return {"ok": True}

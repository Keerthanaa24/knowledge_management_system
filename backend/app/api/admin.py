from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update
from ..database import get_db
from ..models.user import User


router = APIRouter(prefix="/admin", tags=["Admin"])


@router.get("/pending-users")
async def list_pending_users(db: AsyncSession = Depends(get_db)):
    """Return all users who are not yet approved."""
    stmt = select(User).where(User.is_approved == False)
    result = await db.execute(stmt)
    users = result.scalars().all()
    return [
        {
            "employee_id": u.employee_id,
            "name": u.name,
            "email": u.email,
            "role": u.role,
            "phone": u.phone or "",
            "requested_at": u.created_at.isoformat() if u.created_at else None,
        }
        for u in users
    ]


@router.post("/approve/{employee_id}")
async def approve_user(employee_id: str, db: AsyncSession = Depends(get_db)):
    """Approve a user by employee ID."""
    stmt = select(User).where(User.employee_id == employee_id)
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.is_approved:
        return {"message": "User already approved"}
    user.is_approved = True
    await db.commit()
    return {"message": f"User {employee_id} approved"}


@router.post("/reject/{employee_id}")
async def reject_user(employee_id: str, db: AsyncSession = Depends(get_db)):
    """Reject (delete) a pending user."""
    stmt = select(User).where(User.employee_id == employee_id)
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.is_approved:
        raise HTTPException(
            status_code=400, detail="Cannot reject an already approved user")
    await db.delete(user)
    await db.commit()
    return {"message": f"User {employee_id} rejected"}


@router.get("/users")
async def list_all_users(db: AsyncSession = Depends(get_db)):
    stmt = select(User)
    result = await db.execute(stmt)
    users = result.scalars().all()
    return [
        {
            "id": u.employee_id,
            "name": u.name,
            "email": u.email,
            "role": u.role,
            "phone": u.phone or "",
        }
        for u in users
    ]

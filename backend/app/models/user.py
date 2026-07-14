from sqlalchemy import Integer, DateTime
from ..database import Base
from sqlalchemy import Column, String, Boolean, TIMESTAMP, func
from sqlalchemy.dialects.postgresql import UUID
import uuid


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(String(20), unique=True, index=True, nullable=False)
    name = Column(String(100), nullable=False)
    email = Column(String(255), unique=True, nullable=False)
    phone = Column(String(20), nullable=True)
    role = Column(String(20), nullable=False, default="User")
    last_login = Column(TIMESTAMP(timezone=True), nullable=True)

    hashed_password = Column(String(255), nullable=False)

    # TOTP fields for Microsoft Authenticator
    totp_secret = Column(String(32), nullable=True)
    totp_enabled = Column(Boolean, default=False)

    # Account status
    is_approved = Column(Boolean, default=False)
    is_locked = Column(Boolean, default=False)
    failed_attempts = Column(Integer, default=0)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    profile_photo = Column(String, nullable=True)

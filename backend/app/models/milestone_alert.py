from sqlalchemy import Column, Integer, String, Boolean, TIMESTAMP, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from ..database import Base


class MilestoneAlert(Base):
    __tablename__ = "milestone_alerts"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(String, ForeignKey("users.employee_id"), nullable=False)
    points_threshold = Column(Integer, nullable=False)
    acknowledged = Column(Boolean, default=False)
    remind_after_next_login = Column(Boolean, default=False)
    created_at = Column(TIMESTAMP(timezone=True),
                        default=lambda: datetime.now(timezone.utc))

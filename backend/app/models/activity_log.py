from sqlalchemy import Column, Integer, String, TIMESTAMP, Text, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from ..database import Base


class ActivityLog(Base):
    __tablename__ = "activity_logs"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey(
        "documents.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(String, nullable=False)          # employee_id
    # "uploaded", "updated", "viewed"
    action = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    created_at = Column(TIMESTAMP(timezone=True),
                        default=lambda: datetime.now(timezone.utc))

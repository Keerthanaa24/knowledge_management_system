from sqlalchemy import Column, Integer, String, ForeignKey, UniqueConstraint
from sqlalchemy.orm import relationship
from ..database import Base


class Folder(Base):
    __tablename__ = "folders"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    client_name = Column(String, nullable=False, index=True)
    parent_id = Column(Integer, ForeignKey(
        "folders.id", ondelete="CASCADE"), nullable=True)
    path = Column(String, nullable=False, unique=True)   # e.g. "BBT/Finance"

    children = relationship(
        "Folder", back_populates="parent", cascade="all, delete-orphan")
    parent = relationship(
        "Folder", back_populates="children", remote_side=[id])

    __table_args__ = (
        UniqueConstraint("client_name", "path", name="uq_folder_path"),
    )

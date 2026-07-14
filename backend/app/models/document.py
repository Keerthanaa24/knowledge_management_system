from sqlalchemy import Column, Integer, String, Boolean, Text, TIMESTAMP, ForeignKey
from sqlalchemy.orm import relationship
from ..database import Base


class Document(Base):
    __tablename__ = "documents"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, default="Untitled")
    description = Column(Text)
    file_name = Column(String)
    file_type = Column(String)
    size = Column(String)
    category = Column(String)
    tags = Column(String)
    client = Column(String)
    module = Column(String)
    activity = Column(String)
    sub_activity = Column(String)
    uploaded_by = Column(String, nullable=False, default="unknown")
    created_at = Column(TIMESTAMP(timezone=True), nullable=False)
    updated_at = Column(TIMESTAMP(timezone=True), nullable=False)
    current_version = Column(String, default="v1.0")
    archived = Column(Boolean, default=False)
    sub_folder = Column(String)
    storage_key = Column(String, unique=True, nullable=True)
    archived_at = Column(TIMESTAMP(timezone=True), nullable=True)
    preview_key = Column(String, unique=True, nullable=True)

    # ── New column to link document to its folder ──
    folder_id = Column(Integer, ForeignKey("folders.id"), nullable=True)

    # ── Relationship to DocumentVersion (indented correctly) ──
    versions = relationship(
        "DocumentVersion",
        backref="document",
        cascade="all, delete-orphan",
    )


class DocumentVersion(Base):
    __tablename__ = "document_versions"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey(
        "documents.id", ondelete="CASCADE"))
    version = Column(String)
    notes = Column(Text)
    author = Column(String)
    created_at = Column(TIMESTAMP(timezone=True), nullable=False)
    storage_key = Column(String, nullable=True)

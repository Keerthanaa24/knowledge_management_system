from pydantic import BaseModel, Field
from typing import List, Optional


class VersionCreate(BaseModel):
    version: str
    notes: str


class VersionOut(BaseModel):
    id: str
    version: str
    date: str
    author: str
    notes: str


class DocumentBase(BaseModel):
    title: str
    description: Optional[str] = ""
    category: str = "General"
    tags: List[str] = []
    client: str
    module: Optional[str] = None
    activity: Optional[str] = None
    subActivity: Optional[str] = None
    subFolder: Optional[str] = None


class DocumentCreate(DocumentBase):
    size: Optional[str] = None
    file_type: Optional[str] = None
    file_name: Optional[str] = None


class DocumentUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    category: Optional[str] = None
    tags: Optional[List[str]] = None
    client: Optional[str] = None
    module: Optional[str] = None
    activity: Optional[str] = None
    subActivity: Optional[str] = None
    subFolder: Optional[str] = None
    fileName: Optional[str] = Field(None, alias="file_name")
    fileType: Optional[str] = Field(None, alias="file_type")

    class Config:
        populate_by_name = True


class DocumentOut(DocumentBase):
    id: str
    fileName: str = Field(alias="file_name")
    fileType: str = Field(alias="file_type")
    size: str
    uploadedBy: str = Field(alias="uploaded_by")
    uploadedByName: Optional[str] = None
    createdAt: str = Field(alias="created_at")
    updatedAt: Optional[str] = Field(None, alias="updated_at")
    currentVersion: str = Field(alias="current_version")
    versions: List[VersionOut] = []
    archived: bool
    archivedAt: Optional[str] = None
    subFolder: Optional[str] = None

    class Config:
        populate_by_name = True


class ClientStats(BaseModel):
    name: str
    count: int

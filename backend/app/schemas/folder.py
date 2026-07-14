from pydantic import BaseModel
from typing import List, Optional


class FolderCreate(BaseModel):
    name: str
    parent_path: Optional[str] = None


class FolderOut(BaseModel):
    id: int
    name: str
    path: str
    children: List["FolderOut"] = []

    class Config:
        from_attributes = True

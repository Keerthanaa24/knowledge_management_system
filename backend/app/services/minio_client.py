import os
import tempfile
from minio import Minio
from datetime import timedelta
from minio.error import S3Error
from ..config import settings

# Global MinIO client – created once
_client = None


def get_minio_client() -> Minio:
    global _client
    if _client is None:
        _client = Minio(
            settings.MINIO_ENDPOINT,
            access_key=settings.MINIO_ACCESS_KEY,
            secret_key=settings.MINIO_SECRET_KEY,
            secure=settings.MINIO_SECURE,
        )
        # Ensure the bucket exists
        if not _client.bucket_exists(settings.MINIO_BUCKET):
            _client.make_bucket(settings.MINIO_BUCKET)
    return _client


def save_upload_file(local_path: str, storage_key: str) -> None:
    """Upload a local file to MinIO. 'local_path' is the temp file on disk."""
    client = get_minio_client()
    client.fput_object(
        settings.MINIO_BUCKET,
        storage_key,
        local_path,
    )


def get_file_path(storage_key: str) -> str:
    """Return a presigned URL valid for 1 hour (for download/preview)."""
    client = get_minio_client()
    return client.presigned_get_object(
        settings.MINIO_BUCKET,
        storage_key,
        expires=timedelta(hours=1),
    )


def delete_file(storage_key: str) -> None:
    """Delete an object from MinIO."""
    client = get_minio_client()
    try:
        client.remove_object(settings.MINIO_BUCKET, storage_key)
    except S3Error:
        pass


def download_to_temp(storage_key: str) -> str:
    """Download object to a temporary file and return its path.
    Used for document indexing (text extraction)."""
    client = get_minio_client()
    fd, tmp_path = tempfile.mkstemp()
    os.close(fd)
    client.fget_object(settings.MINIO_BUCKET, storage_key, tmp_path)
    return tmp_path


def get_object_stream(storage_key: str):
    """Return a tuple (response_stream, content_type, filename) from MinIO."""
    client = get_minio_client()
    response = client.get_object(settings.MINIO_BUCKET, storage_key)
    # MinIO's get_object returns a urllib3 response; headers contain Content-Type etc.
    content_type = response.headers.get(
        'Content-Type', 'application/octet-stream')
    # You can derive filename from storage_key or use a default; we'll use the storage_key
    return response, content_type, storage_key

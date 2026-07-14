import os
import re
import asyncio
import json
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from langchain_community.vectorstores import PGVector
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_text_splitters import RecursiveCharacterTextSplitter
from .text_extractor import extract_text
from .minio_client import get_file_path
from ..config import settings
from .minio_client import download_to_temp

# Local embedding model – free, no API key needed
# 384 dims, fast and accurate
EMBEDDING_MODEL = "sentence-transformers/all-MiniLM-L6-v2"

embeddings = HuggingFaceEmbeddings(
    model_name=EMBEDDING_MODEL,
    model_kwargs={'device': 'cpu'},          # change to 'cuda' if you have GPU
    encode_kwargs={'normalize_embeddings': False}
)

sync_url = settings.database_url.replace("+asyncpg", "+psycopg2")
sync_url = re.sub(r'(\?|\&)ssl=require', '', sync_url)
COLLECTION_NAME = "nordia_documents"

# BM25 storage path
BM25_DIR = settings.upload_dir
BM25_PATH = os.path.join(BM25_DIR, "bm25_chunks.json")
os.makedirs(BM25_DIR, exist_ok=True)


def get_vector_store():
    try:
        store = PGVector(
            collection_name=COLLECTION_NAME,
            connection_string=sync_url,
            embedding_function=embeddings,
        )
        return store
    except Exception as e:
        print(f"Error creating vector store: {e}")
        return None


def index_document_sync(db_session, doc_id: int):
    from ..models.document import Document
    doc = db_session.query(Document).get(doc_id)
    if not doc or not doc.storage_key:
        return

    # Download from MinIO to a temporary file
    file_path = download_to_temp(doc.storage_key)
    if not file_path or not os.path.exists(file_path):
        return

    try:
        file_ext = os.path.splitext(doc.file_name)[1].lstrip(
            '.').lower() if doc.file_name else ""
        text = extract_text(file_path, file_ext)
        if not text or len(text) < 20:
            return

        text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=1000,
            chunk_overlap=200,
            separators=["\n\n", "\n", ". ", " ", ""],
            length_function=len,
        )
        chunks = text_splitter.split_text(text)

        metadatas = [
            {"document_id": doc_id, "title": doc.title, "source": doc.file_name}
            for _ in chunks
        ]

        vectorstore = get_vector_store()
        if vectorstore is None:
            print(
                f"Vector store not available – skipping index for document {doc_id}")
            return

        vectorstore.create_collection()
        try:
            vectorstore.delete(filter={"document_id": doc_id})
        except Exception as e:
            print(f"Could not delete old chunks: {e}")

        vectorstore.add_texts(texts=chunks, metadatas=metadatas)

        # BM25 update
        try:
            if os.path.exists(BM25_PATH):
                with open(BM25_PATH, 'r', encoding='utf-8') as f:
                    all_chunks = json.load(f)
            else:
                all_chunks = []

            all_chunks = [c for c in all_chunks if c.get(
                "metadata", {}).get("document_id") != doc_id]
            for chunk, meta in zip(chunks, metadatas):
                all_chunks.append({"text": chunk, "metadata": meta})

            with open(BM25_PATH, 'w', encoding='utf-8') as f:
                json.dump(all_chunks, f, ensure_ascii=False)

            print(f"BM25 updated for document {doc_id}")
        except Exception as e:
            print(f"Failed to update BM25 index: {e}")

        print(
            f"Indexed document {doc_id} – {len(chunks)} chunks (Vector + BM25)")

    finally:
        # Clean up temporary file
        try:
            os.unlink(file_path)
        except OSError:
            pass


async def index_document(db: AsyncSession, doc_id: int):
    from ..database import async_session as asm
    async with asm() as session:
        from sqlalchemy import create_engine
        from sqlalchemy.orm import Session

        sync_engine_url = settings.database_url.replace(
            "+asyncpg", "+psycopg2")
        sync_engine_url = re.sub(r'(\?|\&)ssl=require', '', sync_engine_url)
        sync_engine = create_engine(sync_engine_url)

        with Session(sync_engine) as sync_session:
            index_document_sync(sync_session, doc_id)


async def index_all_documents(db_session):
    from ..models.document import Document
    result = await db_session.execute(select(Document).where(Document.archived == False))
    docs = result.scalars().all()

    from sqlalchemy import create_engine
    from sqlalchemy.orm import Session

    sync_engine_url = settings.database_url.replace("+asyncpg", "+psycopg2")
    sync_engine_url = re.sub(r'(\?|\&)ssl=require', '', sync_engine_url)
    sync_engine = create_engine(sync_engine_url)

    with Session(sync_engine) as sync_session:
        for doc in docs:
            try:
                index_document_sync(sync_session, doc.id)
            except Exception as e:
                print(f"Failed to index document {doc.id}: {e}")

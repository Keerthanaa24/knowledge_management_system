# backend/index_documents.py
import asyncio
import os
import re
import warnings
from app.database import async_session
from app.services.document_indexer import index_all_documents, COLLECTION_NAME, embeddings
from langchain_community.vectorstores import PGVector
from app.config import settings

warnings.filterwarnings("ignore", category=UserWarning, module="langchain")
warnings.filterwarnings("ignore", category=DeprecationWarning)
warnings.filterwarnings(
    "ignore", message=".*LangChainPendingDeprecationWarning.*")
warnings.filterwarnings("ignore", message=".*LangChainDeprecationWarning.*")


async def main():
    sync_url = settings.database_url.replace("+asyncpg", "+psycopg2")
    sync_url = re.sub(r'(\?|\&)ssl=require', '', sync_url)

    # Drop any existing PGVector tables to ensure schema matches current langchain version
    from sqlalchemy import create_engine, text
    sync_engine = create_engine(sync_url)
    with sync_engine.connect() as conn:
        conn.execute(
            text("DROP TABLE IF EXISTS langchain_pg_embedding CASCADE"))
        conn.execute(
            text("DROP TABLE IF EXISTS langchain_pg_collection CASCADE"))
        conn.commit()
    print("Old tables dropped (if they existed).")

    store = PGVector(
        collection_name=COLLECTION_NAME,
        connection_string=sync_url,
        embedding_function=embeddings,
    )
    # This will create both tables with the exact schema required by your installed langchain version
    store.create_collection()
    print("New vector collection created with correct schema.")

    async with async_session() as db:
        await index_all_documents(db)
        print("Indexing complete.")

if __name__ == "__main__":
    asyncio.run(main())

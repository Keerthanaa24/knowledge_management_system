from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from .api import dashboard
from .api import documents
from .models.document import Document, DocumentVersion
from .database import engine, Base, async_session
from .models.user import User
from .utils.security import get_password_hash
from .services.totp_service import generate_totp_secret, get_totp_uri
from .api import chatbot
from .api import auth, admin
from sqlalchemy import text
from .api import folders
from .models.folder import Folder
from .api import profile

app = FastAPI(
    title="Nordia KMS API",
    description="Enterprise Knowledge Management System",
    version="1.0.0"
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:8080",
                   "http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def init_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


@app.on_event("startup")
async def init_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        # Create chatbot tables if they don't exist
        await conn.execute(text("""
            CREATE TABLE IF NOT EXISTS conversations (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                title TEXT NOT NULL DEFAULT 'New Chat',
                doc_id INTEGER,
                created_at TIMESTAMPTZ DEFAULT now(),
                regeneration_history JSONB DEFAULT '[]'
            );
        """))
        await conn.execute(text("""
            CREATE TABLE IF NOT EXISTS messages (
                id SERIAL PRIMARY KEY,
                conversation_id TEXT REFERENCES conversations(id) ON DELETE CASCADE,
                role TEXT NOT NULL CHECK (role IN ('user','assistant')),
                content TEXT NOT NULL,
                created_at TIMESTAMPTZ DEFAULT now()
            );
        """))


@app.on_event("startup")
async def seed_admin():
    async with async_session() as db:
        stmt = select(User).where(User.employee_id == "NRADMIN01")
        result = await db.execute(stmt)
        admin = result.scalar_one_or_none()

        if not admin:
            # Create admin for the first time
            totp_secret = generate_totp_secret()
            admin = User(
                employee_id="NRADMIN01",
                name="System Admin",
                email="admin@nordia.in",
                phone="+91-0000000000",
                role="Admin",
                hashed_password=get_password_hash("admin123"),
                totp_secret=totp_secret,
                totp_enabled=True,
                is_approved=True,
            )
            db.add(admin)
            await db.commit()
            uri = get_totp_uri(admin.email, admin.totp_secret)
            print("\n" + "=" * 50)
            print("NEW ADMIN CREATED – scan this QR code:")
            print(uri)
            print("Manual key:", admin.totp_secret)
            print("=" * 50 + "\n")
        else:
            # Admin already exists – print their secret URI for reference
            uri = get_totp_uri(admin.email, admin.totp_secret)
            print("\n" + "=" * 50)
            print("ADMIN TOTP URI (already exists):")
            print(uri)
            print("Manual key:", admin.totp_secret)
            print("=" * 50 + "\n")


# Preload the LLM so the first query responds instantly
@app.on_event("startup")
async def preload_model():
    try:
        from .services.llm_provider import get_llm
        llm = get_llm()
        llm.invoke("ping")
        print("LLM model preloaded and ready.")
    except Exception as e:
        print(f"LLM preload warning: {e}")


@app.on_event("startup")
async def seed_folders():
    async with async_session() as db:
        # Check if any folder already exists – fetch one row safely
        result = await db.execute(select(Folder).limit(1))
        if result.scalars().first() is not None:
            return  # already seeded

        # Create initial BBT tree
        bbt = Folder(name="BBT", client_name="BBT", path="BBT", parent_id=None)
        db.add(bbt)
        await db.flush()

        subfolders = [
            "Network Security", "Finance", "HR",
            "Sales Proposals", "Programs", "General"
        ]
        for name in subfolders:
            db.add(Folder(
                name=name,
                client_name="BBT",
                parent_id=bbt.id,
                path=f"BBT/{name}"
            ))
        # Add Nordia
        nordia = Folder(name="Nordia", client_name="Nordia",
                        path="Nordia", parent_id=None)
        db.add(nordia)
        await db.commit()


app.include_router(auth.router, prefix="/api/auth", tags=["Authentication"])
app.include_router(admin.router, prefix="/api")
app.include_router(chatbot.router, prefix="/api")
app.include_router(folders.router, prefix="/api")
app.include_router(documents.router, prefix="/api")
app.include_router(dashboard.router, prefix="/api")
app.include_router(profile.router, prefix="/api")

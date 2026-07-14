import asyncio
from app.database import Base, engine
from app.models import user, document, folder, activity_log, milestone_alert


async def create_all():
    async with engine.begin() as conn:
        # Create all tables (if they already exist, this does nothing)
        await conn.run_sync(Base.metadata.create_all)
    print("All tables created successfully.")

if __name__ == "__main__":
    asyncio.run(create_all())

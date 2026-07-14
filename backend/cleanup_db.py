import re
import os
from app.config import settings
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session
from app.models.user import User
from app.models.document import Document
from app.models.activity_log import ActivityLog
from app.models.milestone_alert import MilestoneAlert

sync_url = settings.database_url.replace("+asyncpg", "+psycopg2")
sync_url = re.sub(r'(\?|\&)ssl=require', '', sync_url)
engine = create_engine(sync_url)

# Add all test user names you want to remove
TEST_USER_NAMES = ['Keerthanaa', 'Pravin', 'Meena']   # add more if needed


def cleanup():
    with Session(engine) as db:
        # 1. Find test users' employee IDs
        test_users = db.query(User).filter(
            User.name.in_(TEST_USER_NAMES)).all()
        test_emp_ids = [u.employee_id for u in test_users]

        if test_emp_ids:
            # 2. Delete conversations and messages of test users
            db.execute(text("DELETE FROM messages WHERE conversation_id IN (SELECT id FROM conversations WHERE user_id IN :ids)"),
                       {"ids": tuple(test_emp_ids)})
            db.execute(text("DELETE FROM conversations WHERE user_id IN :ids"),
                       {"ids": tuple(test_emp_ids)})

            # 3. Delete activity logs of test users
            db.query(ActivityLog).filter(ActivityLog.user_id.in_(
                test_emp_ids)).delete(synchronize_session=False)

            # 4. Delete milestone alerts of test users
            db.query(MilestoneAlert).filter(MilestoneAlert.user_id.in_(
                test_emp_ids)).delete(synchronize_session=False)

            # 5. Delete the test users
            db.query(User).filter(User.employee_id.in_(
                test_emp_ids)).delete(synchronize_session=False)

        # 6. Delete all documents (and everything linked to them)
        # First remove conversations/messages linked to any document
        db.execute(text(
            "DELETE FROM messages WHERE conversation_id IN (SELECT id FROM conversations WHERE doc_id IS NOT NULL)"))
        db.execute(text("DELETE FROM conversations WHERE doc_id IS NOT NULL"))
        # Remove document versions (cascade will also happen, but we do it explicitly)
        db.execute(text("DELETE FROM document_versions"))
        # Finally delete all documents
        db.query(Document).delete(synchronize_session=False)

        # 7. Drop vector tables
        db.execute(text("DROP TABLE IF EXISTS langchain_pg_embedding CASCADE"))
        db.execute(text("DROP TABLE IF EXISTS langchain_pg_collection CASCADE"))

        db.commit()
        print("✅ All test users, documents, and vector data removed.")


if __name__ == "__main__":
    cleanup()

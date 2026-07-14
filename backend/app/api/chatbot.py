import uuid
import json
import asyncio
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text
from pydantic import BaseModel
from typing import Optional, List
from ..database import get_db
from ..services import chatbot_service
from ..utils.security import verify_token

router = APIRouter(prefix="/chat", tags=["chatbot"])

# -------- Auth dependency ----------


async def get_current_user(request: Request) -> str:
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        return "demo"
    token = auth.split(" ", 1)[1]
    payload = verify_token(token)
    return payload.get("sub", "demo") if payload else "demo"

# -------- Schemas ----------


class ChatRequest(BaseModel):
    question: str
    doc_id: Optional[int] = None
    conversation_id: Optional[str] = None
    temperature: float = 0.7          # NEW – higher = more creative


class ChatResponse(BaseModel):
    answer: str
    sources: list[str]
    conversation_id: str


class SummarizeRequest(BaseModel):
    doc_id: int
    title: str
    description: str


class ConvListItem(BaseModel):
    id: str
    title: str
    doc_id: Optional[int] = None


class ConvDetail(BaseModel):
    id: str
    title: str
    doc_id: Optional[int] = None
    messages: list[dict]
    regeneration_history: list[str] = []


class EditRequest(BaseModel):
    original_index: int
    new_question: str


class SaveHistoryRequest(BaseModel):
    history: list[str]

# -------- Helpers ----------


async def _ensure_conversation(db: AsyncSession, conv_id: Optional[str], title: str, doc_id: Optional[int], user_id: str) -> str:
    if not conv_id:
        conv_id = f"conv_{uuid.uuid4().hex[:12]}"
        await db.execute(
            text("INSERT INTO conversations (id, user_id, title, doc_id, regeneration_history) VALUES (:id, :uid, :title, :doc_id, '[]')"),
            {"id": conv_id, "uid": user_id,
                "title": title[:80], "doc_id": doc_id}
        )
    else:
        existing = (await db.execute(text("SELECT id FROM conversations WHERE id = :id AND user_id = :uid"), {"id": conv_id, "uid": user_id})).fetchone()
        if not existing:
            conv_id = f"conv_{uuid.uuid4().hex[:12]}"
            await db.execute(
                text("INSERT INTO conversations (id, user_id, title, doc_id, regeneration_history) VALUES (:id, :uid, :title, :doc_id, '[]')"),
                {"id": conv_id, "uid": user_id,
                    "title": title[:80], "doc_id": doc_id}
            )
    await db.commit()
    return conv_id

# -------- Endpoints ----------


@router.post("/query/stream")
async def chat_query_stream(data: ChatRequest, db: AsyncSession = Depends(get_db), user_id: str = Depends(get_current_user)):
    conv_id = await _ensure_conversation(db, data.conversation_id, data.question, data.doc_id, user_id)

    # Save user message
    await db.execute(
        text("INSERT INTO messages (conversation_id, role, content) VALUES (:cid, 'user', :content)"),
        {"cid": conv_id, "content": data.question}
    )
    await db.commit()

    async def event_stream():
        full_answer = ""
        try:
            async for token in chatbot_service.stream_chat(data.question, data.doc_id, data.temperature):
                full_answer += token
                yield f"data: {json.dumps({'token': token})}\n\n"
                await asyncio.sleep(0)
            yield f"data: {json.dumps({'done': True, 'conversation_id': conv_id})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'error': str(e)})}\n\n"
        finally:
            if full_answer:
                await db.execute(
                    text(
                        "INSERT INTO messages (conversation_id, role, content) VALUES (:cid, 'assistant', :content)"),
                    {"cid": conv_id, "content": full_answer}
                )
                await db.commit()

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"X-Conversation-Id": conv_id}
    )


@router.post("/query", response_model=ChatResponse)
async def chat_query(data: ChatRequest, db: AsyncSession = Depends(get_db), user_id: str = Depends(get_current_user)):
    conv_id = await _ensure_conversation(db, data.conversation_id, data.question, data.doc_id, user_id)

    await db.execute(
        text("INSERT INTO messages (conversation_id, role, content) VALUES (:cid, 'user', :content)"),
        {"cid": conv_id, "content": data.question}
    )

    result = await chatbot_service.query_chatbot(data.question, data.doc_id)
    answer = result["answer"]
    sources = result["sources"]

    await db.execute(
        text("INSERT INTO messages (conversation_id, role, content) VALUES (:cid, 'assistant', :content)"),
        {"cid": conv_id, "content": answer}
    )
    await db.commit()

    return ChatResponse(answer=answer, sources=sources, conversation_id=conv_id)


@router.post("/summarize")
async def summarize(data: SummarizeRequest, db: AsyncSession = Depends(get_db), user_id: str = Depends(get_current_user)):
    # Generate the summary
    summary = await chatbot_service.summarize_document(data.doc_id, data.title, data.description)

    # Create a new conversation immediately so the frontend can use it
    conv_id = f"conv_{uuid.uuid4().hex[:12]}"
    first_message = summary + "\n\nAsk me anything about this document!"
    await db.execute(
        text("INSERT INTO conversations (id, user_id, title, doc_id, regeneration_history) VALUES (:id, :uid, :title, :doc_id, '[]')"),
        {"id": conv_id, "uid": user_id,
            "title": data.title[:80], "doc_id": data.doc_id}
    )
    await db.execute(
        text("INSERT INTO messages (conversation_id, role, content) VALUES (:cid, 'assistant', :content)"),
        {"cid": conv_id, "content": first_message}
    )
    await db.commit()

    return {"summary": summary, "conversation_id": conv_id}


@router.get("/conversations", response_model=List[ConvListItem])
async def list_conversations(db: AsyncSession = Depends(get_db), user_id: str = Depends(get_current_user)):
    result = await db.execute(
        text("SELECT id, title, doc_id FROM conversations WHERE user_id = :uid ORDER BY created_at DESC"),
        {"uid": user_id}
    )
    rows = result.fetchall()
    return [ConvListItem(id=r[0], title=r[1], doc_id=r[2]) for r in rows]


@router.get("/conversations/{conv_id}", response_model=ConvDetail)
async def get_conversation(conv_id: str, db: AsyncSession = Depends(get_db), user_id: str = Depends(get_current_user)):
    conv = (await db.execute(
        text("SELECT id, title, doc_id, regeneration_history FROM conversations WHERE id = :id AND user_id = :uid"),
        {"id": conv_id, "uid": user_id}
    )).fetchone()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    msgs = (await db.execute(
        text("SELECT role, content FROM messages WHERE conversation_id = :cid ORDER BY id"),
        {"cid": conv_id}
    )).fetchall()

    history = conv[3] if conv[3] else []
    if isinstance(history, str):
        history = json.loads(history)

    return ConvDetail(id=conv[0], title=conv[1], doc_id=conv[2],
                      messages=[{"role": m[0], "content": m[1]} for m in msgs],
                      regeneration_history=history)

# -------- Edit / Regenerate --------


@router.post("/conversations/{conv_id}/edit")
async def edit_and_regenerate(conv_id: str, data: EditRequest, db: AsyncSession = Depends(get_db), user_id: str = Depends(get_current_user)):
    conv = (await db.execute(
        text("SELECT id, doc_id FROM conversations WHERE id = :id AND user_id = :uid"),
        {"id": conv_id, "uid": user_id}
    )).fetchone()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    all_msgs = (await db.execute(
        text("SELECT id FROM messages WHERE conversation_id = :cid ORDER BY id"),
        {"cid": conv_id}
    )).fetchall()
    if data.original_index >= len(all_msgs):
        raise HTTPException(status_code=400, detail="Invalid message index")
    delete_from_id = all_msgs[data.original_index][0]
    await db.execute(
        text("DELETE FROM messages WHERE conversation_id = :cid AND id >= :mid"),
        {"cid": conv_id, "mid": delete_from_id}
    )
    await db.commit()

    result = await chatbot_service.query_chatbot(data.new_question, conv.doc_id)
    answer = result["answer"]

    await db.execute(
        text("INSERT INTO messages (conversation_id, role, content) VALUES (:cid, 'user', :content)"),
        {"cid": conv_id, "content": data.new_question}
    )
    await db.execute(
        text("INSERT INTO messages (conversation_id, role, content) VALUES (:cid, 'assistant', :content)"),
        {"cid": conv_id, "content": answer}
    )
    await db.commit()

    return {"answer": answer, "sources": result["sources"]}

# -------- Save regeneration history (persist) --------


@router.post("/conversations/{conv_id}/history")
async def save_history(conv_id: str, data: SaveHistoryRequest, db: AsyncSession = Depends(get_db), user_id: str = Depends(get_current_user)):
    await db.execute(
        text("UPDATE conversations SET regeneration_history = :hist WHERE id = :id AND user_id = :uid"),
        {"hist": json.dumps(data.history), "id": conv_id, "uid": user_id}
    )
    await db.commit()
    return {"ok": True}


@router.delete("/conversations/{conv_id}")
async def delete_conversation(conv_id: str, db: AsyncSession = Depends(get_db), user_id: str = Depends(get_current_user)):
    # Only the owner can delete
    result = await db.execute(
        text("DELETE FROM conversations WHERE id = :id AND user_id = :uid"),
        {"id": conv_id, "uid": user_id}
    )
    await db.commit()
    if result.rowcount == 0:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return {"ok": True}

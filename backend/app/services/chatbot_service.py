from ..config import settings
from langchain_core.prompts import PromptTemplate
from langchain_community.vectorstores import PGVector
from langchain_huggingface import HuggingFaceEmbeddings   # new
from .llm_provider import get_llm, get_llm_streaming
from typing import AsyncIterator, Optional, List, Dict, Any
import asyncio
import re
import os
import json
import numpy as np
from rank_bm25 import BM25Okapi

sync_url = settings.database_url

# Local embedding model – same as in document_indexer.py
embeddings = HuggingFaceEmbeddings(
    model_name="sentence-transformers/all-MiniLM-L6-v2",
    model_kwargs={'device': 'cpu'},
    encode_kwargs={'normalize_embeddings': False}
)

sync_url = sync_url.replace("+asyncpg", "+psycopg2")
sync_url = re.sub(r'(\?|\&)ssl=require', '', sync_url)
CONNECTION_STRING = sync_url
COLLECTION_NAME = "nordia_documents"
BM25_PATH = os.path.join(settings.upload_dir, "bm25_chunks.json")


def _load_bm25_index() -> tuple:
    if not os.path.exists(BM25_PATH):
        return None, [], []
    try:
        with open(BM25_PATH, 'r', encoding='utf-8') as f:
            all_chunks = json.load(f)
        if not all_chunks:
            return None, [], []
        texts = [chunk["text"] for chunk in all_chunks]
        metadatas = [chunk["metadata"] for chunk in all_chunks]
        tokenized = [text.lower().split() for text in texts]
        bm25 = BM25Okapi(tokenized)
        return bm25, texts, metadatas
    except Exception as e:
        print(f"BM25 load error: {e}")
        return None, [], []


def get_vector_store():
    try:
        store = PGVector(
            collection_name=COLLECTION_NAME,
            connection_string=CONNECTION_STRING,
            embedding_function=embeddings,
        )
        return store
    except Exception as e:
        print(f"Vector store error: {e}")
        return None


SAP_PROMPT = PromptTemplate(
    template="""You are Nordia Assistant, an enterprise AI expert for SAP systems and Nordia Infotech knowledge management.
You are provided with exact excerpts from a document. Your job is to answer the question using ONLY the given context.
If the question asks for specific information like prerequisites, requirements, steps, or lists, you MUST **quote the relevant lines exactly as they appear** in the context. Do not paraphrase – repeat them word for word.
If the context doesn't contain the answer, say "The document does not contain this information."

Context:
{context}

Question: {question}

Exact Answer:""",
    input_variables=["context", "question"]
)

DEFAULT_K = 6


def _hybrid_search(query: str, vectorstore, doc_id: int = None, k: int = DEFAULT_K) -> List:
    # When filtering by doc_id, retrieve more candidates to ensure we don't miss the relevant chunk
    fetch_k = k * 4 if doc_id else k

    # 1. Vector search – retrieve without filter, then filter in Python
    vector_docs = vectorstore.similarity_search(query, k=fetch_k)
    if doc_id:
        vector_docs = [d for d in vector_docs if d.metadata.get(
            "document_id") == doc_id][:k]

    # 2. BM25 search – filter by doc_id in Python if needed
    bm25, texts, metadatas = _load_bm25_index()
    if bm25 and texts:
        tokenized_query = query.lower().split()
        bm25_scores = bm25.get_scores(tokenized_query)
        if doc_id:
            filtered_indices = [
                i for i, meta in enumerate(metadatas)
                if meta.get("document_id") == doc_id
            ]
            if filtered_indices:
                bm25_scores_filtered = [(i, bm25_scores[i])
                                        for i in filtered_indices]
                top_bm25 = sorted(bm25_scores_filtered,
                                  key=lambda x: x[1], reverse=True)[:k]
            else:
                top_bm25 = []
        else:
            top_indices = np.argsort(bm25_scores)[-k:][::-1]
            top_bm25 = [(i, bm25_scores[i]) for i in top_indices]

        from langchain_core.documents import Document
        bm25_docs = []
        for idx, score in top_bm25:
            doc = Document(page_content=texts[idx], metadata=metadatas[idx])
            bm25_docs.append(doc)
    else:
        bm25_docs = []

    # 3. Combine and deduplicate
    combined = list(vector_docs)
    existing_texts = {doc.page_content for doc in vector_docs}
    for doc in bm25_docs:
        if doc.page_content not in existing_texts:
            combined.append(doc)
            existing_texts.add(doc.page_content)
    return combined[:k]


def _fallback_doc_search(query: str, vectorstore, doc_id: int, max_chunks: int = 50) -> List:
    """
    Retrieve ALL chunks belonging to a document, then do a simple keyword filter
    using the original question and the word 'prerequisites'.
    """
    # Fetch many chunks from the vector store for this document
    all_docs = vectorstore.similarity_search(
        "", k=max_chunks*2)   # empty query to get many docs
    doc_chunks = [d for d in all_docs if d.metadata.get(
        "document_id") == doc_id][:max_chunks]

    # Also get from BM25
    bm25, texts, metadatas = _load_bm25_index()
    if bm25 and texts:
        from langchain_core.documents import Document
        for i, meta in enumerate(metadatas):
            if meta.get("document_id") == doc_id:
                doc_chunks.append(
                    Document(page_content=texts[i], metadata=meta))
        # deduplicate
        seen = set()
        unique_chunks = []
        for d in doc_chunks:
            if d.page_content not in seen:
                seen.add(d.page_content)
                unique_chunks.append(d)
        doc_chunks = unique_chunks[:max_chunks]

    # Simple keyword filter: keep chunks containing any word from the query
    query_words = query.lower().split()
    relevant = [d for d in doc_chunks if any(
        w in d.page_content.lower() for w in query_words)]
    return relevant[:8] if relevant else doc_chunks[:8]


async def query_chatbot(question: str, doc_id: int = None) -> Dict[str, Any]:
    vectorstore = get_vector_store()
    if not vectorstore:
        return {"answer": "Vector store unavailable. Please index documents first.", "sources": []}

    # First attempt – hybrid search (now with wider retrieval)
    docs = _hybrid_search(question, vectorstore, doc_id, k=8)

    # If a specific document is targeted and we got very few or no chunks,
    # brute‑force fetch ALL chunks from that document and do a simple keyword match
    if doc_id and (not docs or len(docs) < 3):
        fallback_docs = _fallback_doc_search(question, vectorstore, doc_id)
        if fallback_docs:
            docs = fallback_docs

    if not docs:
        prompt = f"""You are Nordia Assistant, an enterprise AI for SAP systems.
Answer the following question professionally and concisely.

Question: {question}
Helpful Answer:"""
        llm = get_llm()
        answer = llm.invoke(prompt).content
        return {"answer": answer, "sources": []}

    context = "\n\n".join([d.page_content for d in docs])
    prompt = SAP_PROMPT.format(context=context, question=question)
    llm = get_llm()
    result = llm.invoke(prompt)
    answer = result.content if hasattr(result, 'content') else str(result)
    sources = list(set(doc.metadata.get("source", "") for doc in docs))
    return {"answer": answer, "sources": sources[:3]}


async def summarize_document(doc_id: int, doc_title: str, doc_description: str) -> str:
    vectorstore = get_vector_store()
    if not vectorstore:
        return "Document search is currently unavailable."

    docs = _hybrid_search("summary overview introduction",
                          vectorstore, doc_id, k=8)
    if docs:
        text = "\n\n".join([d.page_content for d in docs])[:3000]
        prompt = f"""You are Nordia Assistant. A user has just opened the document titled "{doc_title}" with description: "{doc_description}".
Here is a sample of the document's content:
---
{text}
---
Write a concise 2-3 sentence summary of what this document is about, and then invite the user to ask specific questions.
Do not include any markdown formatting."""
    else:
        prompt = f"""You are Nordia Assistant. A user has just opened the document titled "{doc_title}" with description: "{doc_description}".
Write a concise 2-3 sentence summary of what this document might be about, based on its title and description, and then invite the user to ask specific questions.
Do not include any markdown formatting."""

    llm = get_llm()
    result = llm.invoke(prompt)
    return result.content if hasattr(result, 'content') else str(result)


async def stream_chat(question: str, doc_id: int = None, temperature: float = 0.0) -> AsyncIterator[str]:
    llm_temp = get_llm_streaming(temperature=temperature)

    vectorstore = get_vector_store()
    if not vectorstore:
        prompt = f"""You are Nordia Assistant, an enterprise AI for SAP systems.
Answer the following question professionally and concisely.

Question: {question}
Helpful Answer:"""
    else:
        docs = _hybrid_search(question, vectorstore, doc_id, k=6)
        if docs:
            context = "\n\n".join([d.page_content for d in docs])
            prompt = SAP_PROMPT.format(context=context, question=question)
        else:
            prompt = f"""You are Nordia Assistant, an enterprise AI for SAP systems.
Answer the following question professionally and concisely.

Question: {question}
Helpful Answer:"""

    last_token = None
    async for chunk in llm_temp.astream(prompt):
        if chunk.content and chunk.content != last_token:
            last_token = chunk.content
            yield chunk.content

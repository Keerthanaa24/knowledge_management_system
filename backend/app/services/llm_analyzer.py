import json
import asyncio
import re
from .llm_provider import get_llm

PROMPT = """Extract metadata from this document snippet. Return ONLY valid JSON.
Fields (all required):
- "title": a short, descriptive title
- "description": a one‑sentence summary
- "category": exactly one of [Technical, Finance, Sales, HR, General, Programs]
- "tags": 3‑5 relevant keywords, comma separated
- "module": one of [SAP BASIS, SAP Security & GRC, SAP BTP & Cloud, SAP Fiori, SAP Automation] or empty string
- "activity": a sub‑area of the module (or empty string)
- "subActivity": finer granularity (or empty string)

Example output:
{{"title":"SAP Fiori Launchpad Configuration","description":"Step‑by‑step guide for configuring the SAP Fiori Launchpad.","category":"Technical","tags":"SAP,Fiori,Launchpad,Configuration","module":"SAP Fiori","activity":"Launchpad","subActivity":"Configuration"}}

Document snippet:
{text}
"""


def _clean_json_text(raw: str) -> str:
    raw = raw.strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1] if "\n" in raw else raw[3:]
        if raw.endswith("```"):
            raw = raw[:-3]
    raw = re.sub(r",\s*([}\]])", r"\1", raw)
    return raw.strip()


async def analyze_document_text(text: str) -> dict:
    snippet = text[:2000] if text else " "
    prompt = PROMPT.format(text=snippet)
    llm = get_llm(temperature=0.0)
    raw = ""
    try:
        response = await asyncio.to_thread(llm.invoke, prompt)
        raw = response.content if hasattr(
            response, "content") else str(response)
        raw = _clean_json_text(raw)
        metadata = json.loads(raw)
    except (json.JSONDecodeError, Exception):
        try:
            match = re.search(r"\{.*\}", raw, re.DOTALL)
            metadata = json.loads(match.group()) if match else {}
        except:
            metadata = {}

    defaults = {
        "title": "Untitled",
        "description": "",
        "category": "General",
        "tags": "",
        "module": "",
        "activity": "",
        "subActivity": ""
    }
    for k, v in defaults.items():
        if k not in metadata or not metadata[k]:
            metadata[k] = v

    tags = metadata.get("tags", "")
    if isinstance(tags, list):
        tags = ", ".join(tags)
    if not tags or tags.strip() == "":
        tags = "general"
    metadata["tags"] = tags
    return metadata

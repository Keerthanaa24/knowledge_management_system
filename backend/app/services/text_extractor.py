import os
import io
import threading
import pypdf
import docx
import openpyxl
import pptx
from typing import Optional
from rapidocr_onnxruntime import RapidOCR
from PIL import Image, ImageEnhance

# ── OCR engine (lazy init) ──────────────────────────────────
_ocr = None


def _get_ocr():
    global _ocr
    if _ocr is None:
        _ocr = RapidOCR()
    return _ocr


# ── Image preprocessing for better OCR ──────────────────────
def _preprocess_image(image_bytes: bytes) -> bytes:
    """Convert to grayscale, increase contrast, and return PNG bytes."""
    try:
        img = Image.open(io.BytesIO(image_bytes)).convert("L")      # grayscale
        enhancer = ImageEnhance.Contrast(img)
        # boost contrast
        img = enhancer.enhance(2.0)
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        return buf.getvalue()
    except Exception:
        return image_bytes   # fallback to original


# ── OCR description of image (with timeout) ──────────────────
def _describe_image(image_bytes: bytes) -> str:
    """Extract text from an image using local OCR (RapidOCR) with a 10‑second timeout."""
    result_text = []

    def _run_ocr():
        try:
            ocr = _get_ocr()
            processed = _preprocess_image(image_bytes)
            res, _ = ocr(processed)
            if res:
                lines = [line[1] for line in res if line[1]]
                result_text.append(" ".join(lines))
        except Exception as e:
            print(f"OCR inner error: {e}")

    thread = threading.Thread(target=_run_ocr)
    thread.start()
    thread.join(timeout=10.0)   # max 10 seconds per image
    if result_text:
        return f"\n[Image Text: {result_text[0]}]\n"
    return ""


# ── Main extraction entry point ──────────────────────────────
def extract_text(file_path: str, file_type: str) -> str:
    ext = file_type.lower()
    try:
        if ext == "pdf":
            return _extract_pdf(file_path)
        elif ext in ("docx", "doc"):
            return _extract_docx(file_path)
        elif ext in ("xlsx", "xls"):
            return _extract_xlsx(file_path)
        elif ext in ("pptx", "ppt"):
            return _extract_pptx(file_path)
        elif ext in ("txt", "md", "csv"):
            with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                return f.read()
        else:
            return ""
    except Exception as e:
        print(f"Text extraction error: {e}")
        return ""


# ── PDF extraction ───────────────────────────────────────────
def _extract_pdf(path: str) -> str:
    text = []
    try:
        with open(path, "rb") as f:
            reader = pypdf.PdfReader(f)
            for page_num, page in enumerate(reader.pages):
                page_text = page.extract_text()
                if page_text:
                    text.append(f"--- Page {page_num + 1} ---\n{page_text}")

                # Extract every image and OCR it
                for idx, image_file_object in enumerate(page.images):
                    try:
                        desc = _describe_image(image_file_object.data)
                        if desc:
                            text.append(desc)
                    except Exception as img_err:
                        print(
                            f"Image extraction error on page {page_num}, img {idx}: {img_err}")
    except Exception as e:
        print(f"PDF extraction error: {e}")
    return "\n".join(text)


# ── DOCX extraction (including tables) ───────────────────────
def _extract_docx(path: str) -> str:
    doc = docx.Document(path)
    paragraphs = []
    for para in doc.paragraphs:
        if para.text.strip():
            paragraphs.append(para.text)
    for table in doc.tables:
        for row in table.rows:
            row_text = " | ".join([cell.text for cell in row.cells])
            paragraphs.append(row_text)
    return "\n".join(paragraphs)


# ── XLSX extraction ──────────────────────────────────────────
def _extract_xlsx(path: str) -> str:
    wb = openpyxl.load_workbook(path, data_only=True)
    full_text = []
    for sheet in wb.sheetnames:
        ws = wb[sheet]
        full_text.append(f"--- Sheet: {sheet} ---")
        for row in ws.iter_rows(values_only=True):
            row_text = " | ".join([str(cell)
                                  for cell in row if cell is not None])
            if row_text.strip():
                full_text.append(row_text)
    return "\n".join(full_text)


# ── PPTX extraction ──────────────────────────────────────────
def _extract_pptx(path: str) -> str:
    prs = pptx.Presentation(path)
    text = []
    for slide_num, slide in enumerate(prs.slides):
        text.append(f"--- Slide {slide_num + 1} ---")
        for shape in slide.shapes:
            if hasattr(shape, "text") and shape.text.strip():
                text.append(shape.text)
    return "\n".join(text)


def extract_text_fast(file_path: str, file_type: str, max_pages: int = 4) -> str:
    """Fast extraction without OCR – used for AI autofill. Only reads first max_pages."""
    ext = file_type.lower()
    try:
        if ext == "pdf":
            return _extract_pdf_fast(file_path, max_pages)
        elif ext in ("docx", "doc"):
            return _extract_docx(file_path)   # docx extraction is already fast
        elif ext in ("xlsx", "xls"):
            return _extract_xlsx(file_path)
        elif ext in ("pptx", "ppt"):
            return _extract_pptx(file_path)
        elif ext in ("txt", "md", "csv"):
            with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                return f.read()
        else:
            return ""
    except Exception as e:
        print(f"Fast text extraction error: {e}")
        return ""


def _extract_pdf_fast(path: str, max_pages: int) -> str:
    """Extract text from first max_pages without OCR."""
    text = []
    try:
        with open(path, "rb") as f:
            reader = pypdf.PdfReader(f)
            for page_num, page in enumerate(reader.pages):
                if page_num >= max_pages:
                    break
                page_text = page.extract_text()
                if page_text:
                    text.append(page_text)
    except Exception as e:
        print(f"Fast PDF extraction error: {e}")
    return "\n".join(text)

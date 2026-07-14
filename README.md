# Nordia Infotech Knowledge Management System (KMS)

Enterprise-grade document management for SAP systems.

## System Requirements

- Python 3.11+ (tested on 3.11.3)
- PostgreSQL 14+ with the pgvector extension installed
- MinIO (or any S3-compatible storage) for document files
- LibreOffice (for converting Office documents to PDF previews) – only needed if you upload Word/Excel/PPT files
- Node.js 18+ and npm for the frontend
- RapidOCR (included in Python dependencies, no extra installation needed)
- Groq API Key (free tier, sign up at https://console.groq.com)

## Project Structure

```text
nordia-kms-main/
├── backend/                               # FastAPI backend
│   ├── app/
│   │   ├── api/                           # API routes (auth, documents, chatbot, folders, etc.)
│   │   ├── models/                        # SQLAlchemy database models
│   │   ├── schemas/                       # Pydantic schemas
│   │   ├── services/                      # Business logic (chatbot, LLM, indexing, etc.)
│   │   ├── utils/                         # Utilities (security, etc.)
│   │   ├── config.py                      # Application configuration
│   │   ├── database.py                    # Database connection
│   │   └── main.py                        # FastAPI entry point
│   ├── uploads/                           # Temporary local uploads (production uses MinIO)
│   ├── .env                               # Environment variables
│   ├── requirements.txt                   # Python dependencies
│   ├── requirements_gemini.txt            # Additional dependencies for LLM features
│   ├── index_documents.py                 # Script to re-index all documents
│   ├── litellm_config.yaml                # Multi-model fallback configuration
│   └── alembic.ini                        # Database migrations (currently unused)
├── src/                                   # React frontend (TanStack Start)
├── public/                                # Static assets
├── dist/                                  # Built frontend
├── package.json                           # Frontend dependencies
├── vite.config.ts                         # Vite configuration
└── wrangler.jsonc                         # Cloudflare Workers config (optional)
```

## Backend Setup

### 1. Clone the repository and navigate to the backend folder

```bash
git clone <repo-url>
cd nordia-kms-main/backend
```

### 2. Create a virtual environment and activate it

```bash
python -m venv venv

# Linux / Mac
source venv/bin/activate

# Windows
.\venv\Scripts\activate
```

### 3. Install dependencies

```bash
pip install -r requirements.txt
pip install -r requirements_gemini.txt
```

The main dependencies are:

- FastAPI + Uvicorn
- SQLAlchemy + asyncpg (async PostgreSQL)
- pgvector (vector storage)
- sentence-transformers (local embeddings)
- langchain
- langchain-community
- langchain-huggingface
- langchain-google-genai
- rank_bm25 (keyword search)
- litellm (multi-model LLM)
- minio (object storage client)
- pypdf
- python-docx
- openpyxl
- python-pptx (document parsing)
- rapidocr-onnxruntime (image OCR)
- Pillow (image processing)
- python-jose (JWT authentication)
- bcrypt
- pyotp
- qrcode (authentication / 2FA)

### 4. Configure environment variables

See the **Environment Variables** section.

### 5. Set up the database

Create a PostgreSQL database named:

```text
nordia_kms
```

Enable the pgvector extension:

```sql
CREATE EXTENSION vector;
```

The tables will be created automatically on first run using SQLAlchemy `create_all`.

### 6. Start the backend

```bash
python -m uvicorn app.main:app --reload --port 8000 
```

The API will be available at:

```text
http://localhost:8000
```

### 7. (Optional) Index existing documents

```bash
python index_documents.py
```

## Frontend Setup

Navigate to the project root (where `package.json` is located):

```bash
cd nordia-kms-main
```

Install dependencies using Bun (recommended) or npm:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

The frontend will run at:

```text
http://localhost:5173
```

To build for production:

```bash
npm run build
```

The output will be in:

```text
dist/
```

## Environment Variables

Create `backend/.env` with the following values:

```env
# Database
DATABASE_URL=postgresql+asyncpg://postgres:password@localhost:5432/nordia_kms

# Security (change these!)
SECRET_KEY=replace-with-a-very-long-random-string-at-least-32-characters
ACCESS_TOKEN_EXPIRE_MINUTES=52560000
REFRESH_TOKEN_EXPIRE_DAYS=7

# App name
APP_NAME=Nordia Infotech KMS

# MinIO / S3 storage
MINIO_ENDPOINT=localhost:9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin
MINIO_BUCKET=nordia-documents
MINIO_SECURE=false

# LLM Provider (Groq – free tier)
GROQ_API_KEY=gsk_your_groq_api_key_here

# LiteLLM master key (for proxy, if used)
LITELLM_MASTER_KEY=sk-litellm-master-key-change-me

# Optional: Google API key (if Gemini fallback is enabled)
# GOOGLE_API_KEY=your_google_api_key

# Upload directory (for temporary files)
UPLOAD_DIR=uploads
```

## Services

### PostgreSQL + pgvector

Install PostgreSQL 14+ and the pgvector extension.

Create the database and enable the extension:

```sql
CREATE DATABASE nordia_kms;
\c nordia_kms
CREATE EXTENSION vector;
```

The backend automatically creates the required tables on startup.

### MinIO Object Storage

Run MinIO locally using Docker:

```bash
docker run -p 9000:9000 -p 9001:9001 \
  -e MINIO_ROOT_USER=minioadmin \
  -e MINIO_ROOT_PASSWORD=minioadmin \
  quay.io/minio/minio server /data --console-address ":9001"
```

Or download the MinIO server binary from **min.io** and run it.

Update `MINIO_ENDPOINT` in `.env` accordingly (for example, `localhost:9000` for local, or your AWS S3 endpoint in production).

The backend automatically creates the `nordia-documents` bucket on first use.

### LiteLLM (Multi-Model Fallback)

The project uses LiteLLM inline. No separate proxy is required unless desired.

`litellm_config.yaml`

```yaml
model_list:
  - model_name: groq-llama-70b
    litellm_params:
      model: groq/llama-3.3-70b-versatile
      api_key: os.environ/GROQ_API_KEY

  - model_name: groq-llama-8b
    litellm_params:
      model: groq/llama-3.1-8b-instant
      api_key: os.environ/GROQ_API_KEY

  - model_name: groq-gemma-9b
    litellm_params:
      model: groq/gemma2-9b-it
      api_key: os.environ/GROQ_API_KEY

litellm_settings:
  fallbacks:
    - groq-llama-70b:
        - groq-llama-8b
        - groq-gemma-9b
  num_retries: 3
```

If the primary model fails (rate limit or outage), LiteLLM automatically retries using the fallback models.

All models are free on Groq's developer tier.

### LibreOffice (for Preview Generation)

If your documents include Word, Excel, or PowerPoint files, install LibreOffice to enable PDF preview generation.

The backend uses the `soffice` command to convert these files into PDF.

On Windows, set `LIBREOFFICE_PATH` in `documents.py` to the correct location (for example, `C:\Program Files\LibreOffice\program\soffice.exe`).

On Linux, LibreOffice is usually already available in the system PATH.

## Running the Application

### Start PostgreSQL and MinIO

Start PostgreSQL and MinIO if running locally.

### Start the backend

```bash
cd backend
source venv/bin/activate      # Linux / Mac
.\venv\Scripts\activate       # Windows

python -m uvicorn app.main:app --reload --port 8000
```

### Start the frontend

```bash
cd nordia-kms-main
npm run dev
```

Open the application at:

```text
http://localhost:5173
```

## Deployment on AWS

- Frontend: Static site hosting on S3 + CloudFront (or Cloudflare Pages)
- Backend: Amazon ECS (Fargate) or EC2 with a Docker container
- Database: Amazon RDS for PostgreSQL with the pgvector extension
- Storage: Amazon S3 instead of MinIO (change `MINIO_ENDPOINT`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`, and `MINIO_BUCKET` to S3 equivalents)
- LLM Proxy (optional): LiteLLM can run inside the backend or as a separate service
- Environment Variables: AWS Secrets Manager or ECS environment variables
- Database Migration: Uses SQLAlchemy `create_all`; Alembic migrations can be added for production
- CI/CD: Frontend deploys from the `dist/` folder; backend can be deployed as a Docker container

## Architecture Overview

```text
┌─────────────┐      ┌──────────────┐      ┌─────────────────┐
│  React UI   │────▶│   FastAPI     │────▶│ PostgreSQL +    │
│ (Vite +     │      │   (Python)    │     │ pgvector        │
│ TanStack)   │◀────│               │◀────│ (metadata,      │
└─────────────┘      └──────┬────────┘     │ vectors)        │
                             │              └────────────────┘
                             │
              ┌──────────────┼──────────────┐
              ▼              ▼              ▼
         ┌─────────┐   ┌──────────┐   ┌───────────┐
         │ MinIO / │   │ LiteLLM  │   │ Groq API  │
         │ S3      │   │ Fallback │   │ (Free)    │
         │ (Files) │   │ Manager  │   │           │
         └─────────┘   └──────────┘   └───────────┘
```

## Key Features

- Chatbot uses Hybrid RAG: semantic search (pgvector) + keyword search (BM25).
- Documents are chunked into 1000-character pieces with 200-character overlap, then embedded using `all-MiniLM-L6-v2` (local, 384-dimensional embeddings).
- Images inside PDFs are OCR processed using RapidOCR (offline, free).
- LLM calls go through LiteLLM, providing automatic failover across three Groq models.
- AI Autofill uses the same LLM to extract metadata from document snippets.


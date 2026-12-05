# BriefReady — Clarity Before Code

**BriefReady** is an AI-powered Project Clarity and Scope Intelligence SaaS platform built by **Team TechNova**. It transforms unstructured client requests (WhatsApp threads, emails, discovery notes) into evidence-backed project briefs while exposing missing decisions, contradictions, and assumption debt before engineering begins.

## Architecture

- **Frontend (`frontend/`)**: React 19 + TypeScript + Vite + Tailwind CSS v4 + Recharts + Lucide icons.
  - 12 screens: Overview Dashboard, My Briefs, Create New Brief, AI Analysis, Evidence Ledger, Scope Time Machine, Assumption Debt Analysis, Client Questions, Scope Negotiator, Brief Health Check, Final Project Brief, and Settings.
- **Backend (`backend/`)**: Python + FastAPI + SQLAlchemy + SQLite (`briefready.db`) + Google Gemini (`google-genai`) with Pydantic structured JSON validation.
  - Modular services: `gemini_service.py`, `extraction_service.py`, `evidence_service.py`, `question_service.py`, `comparison_service.py`, `scoring_service.py`, `mapper.py`.

## Running Locally

### 1. Start the FastAPI Backend

```powershell
cd backend
copy .env.example .env   # Optional: add GEMINI_API_KEY= for live Gemini AI; leave empty for Demo Mode
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### 2. Start the React Frontend

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173/app` in your browser. Vite proxies `/api/*` requests directly to `http://127.0.0.1:8000`.

## Running Tests

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

```powershell
cd frontend
npm run build
```

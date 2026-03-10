"""
LiveKit Token Server + Source Processing API
=============================================
Generates LiveKit JWT tokens and processes source files
(PDFs, DOCX, XLSX, text files, YouTube) for the podcast studio context feed.

Source processing pipeline:
  1. Extract raw text from uploaded file / YouTube / web URL
  2. Send raw text to Claude Haiku 4.5 for interpretation into structured
     podcast-ready talking points, key facts, and discussion angles.
  3. Return both raw text and the LLM-processed summary.

Usage:
    python token_server.py
"""

import io
import logging
import os
import re
from typing import Optional

import anthropic

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from livekit.api import AccessToken, VideoGrants
from pydantic import BaseModel

logger = logging.getLogger("token-server")
logging.basicConfig(level=logging.INFO, format="%(message)s")

load_dotenv(dotenv_path=".env.local", override=True)

LIVEKIT_API_KEY = os.getenv("LIVEKIT_API_KEY")
LIVEKIT_API_SECRET = os.getenv("LIVEKIT_API_SECRET")
LIVEKIT_URL = os.getenv("LIVEKIT_URL", "")
ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY")

if not LIVEKIT_API_KEY or not LIVEKIT_API_SECRET:
    raise RuntimeError(
        "LIVEKIT_API_KEY and LIVEKIT_API_SECRET must be set in .env.local"
    )

if not ANTHROPIC_API_KEY:
    raise RuntimeError(
        "ANTHROPIC_API_KEY must be set in .env.local for source processing"
    )

# Singleton Anthropic client — reuses HTTP connections across calls
_anthropic_client = anthropic.Anthropic(api_key=ANTHROPIC_API_KEY)

app = FastAPI(title="Podcast Studio API")

# Allow the Vite dev server (localhost:5173) to call us
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["POST"],
    allow_headers=["*"],
)


# ── Token endpoint ──────────────────────────────────────────────

class TokenRequest(BaseModel):
    identity: str
    name: str | None = None
    room: str = "podcast-studio"


class TokenResponse(BaseModel):
    token: str
    livekit_url: str


@app.post("/token", response_model=TokenResponse)
async def create_token(req: TokenRequest):
    if not req.identity.strip():
        raise HTTPException(status_code=400, detail="identity is required")

    token = (
        AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET)
        .with_identity(req.identity)
        .with_name(req.name or req.identity)
        .with_grants(
            VideoGrants(
                room_join=True,
                room_create=True,
                room=req.room,
                can_publish=True,
                can_subscribe=True,
                can_publish_data=True,
            )
        )
    )

    jwt = token.to_jwt()
    logger.info(f"[TOKEN] Token issued for '{req.identity}' in room '{req.room}'")
    return TokenResponse(token=jwt, livekit_url=LIVEKIT_URL)


# ── Claude processing helper ─────────────────────────────────────

PROCESS_SYSTEM_PROMPT = """You are a research assistant preparing source material for an AI podcast co-host named Nova.

Your job is to interpret and distill uploaded documents, transcripts, spreadsheets, and web content into a structured briefing that Nova can reference naturally during a live podcast conversation.

Adapt your analysis to the source type:
- Research papers / reports: focus on methodology, findings, and implications
- News articles: focus on the story, stakeholders, and what it means
- Transcripts / interviews: focus on key claims, tensions, and quotable moments
- Spreadsheets / data: focus on trends, outliers, and narrative-worthy numbers
- General documents: focus on the core message and most interesting details

OUTPUT FORMAT — always use this structure:

## SOURCE OVERVIEW
One paragraph summarizing what this source is about and why it matters.

## KEY FACTS & DATA POINTS
- Bullet each important fact, statistic, date, or claim
- Include specific numbers, names, and quotes when available
- Flag anything controversial, surprising, or counterintuitive

## MAIN ARGUMENTS / THEMES
- The core ideas or arguments presented
- Any tensions, debates, or counterpoints raised
- What is NOT said that might be interesting to raise

## DISCUSSION ANGLES
- 2-3 interesting angles Nova could bring up in conversation
- Provocative questions or "what if" framings
- Connections to broader trends or current events

## NOTABLE QUOTES
- Pull out 2-3 direct quotes that are compelling or quotable on air
- Attribute each quote to its speaker/author
- If the source has no direct quotes (e.g. a spreadsheet), skip this section

Keep the briefing concise but rich. Nova needs enough detail to sound informed without needing to read the entire source. Write in a way that is easy to scan during a live show. Use plain text — no markdown links or complex formatting."""


async def process_with_claude(raw_text: str, source_label: str) -> str:
    """Send extracted text to Claude for interpretation. Returns structured summary."""
    # Truncate very long texts to avoid excessive token usage
    max_chars = 80_000
    truncated = raw_text[:max_chars]
    if len(raw_text) > max_chars:
        truncated += f"\n\n[Content truncated at {max_chars:,} characters — original was {len(raw_text):,} characters]"

    message = _anthropic_client.messages.create(
        model="claude-haiku-4-5-20251001",
        max_tokens=2000,
        system=PROCESS_SYSTEM_PROMPT,
        messages=[
            {
                "role": "user",
                "content": f"Process this source material ({source_label}):\n\n{truncated}",
            }
        ],
    )

    return message.content[0].text


def _fallback_summary(raw_text: str, source_label: str) -> str:
    """Generate a minimal summary when Claude processing fails.
    Takes the first ~2000 chars so Nova gets something useful, not a raw dump."""
    preview = raw_text[:2000].strip()
    if len(raw_text) > 2000:
        preview += "..."
    return (
        f"## SOURCE OVERVIEW\n"
        f"[Auto-generated preview — Claude processing was unavailable]\n\n"
        f"Source: {source_label}\n"
        f"Total length: {len(raw_text):,} characters\n\n"
        f"## CONTENT PREVIEW\n{preview}"
    )


# ── Source extraction endpoints ─────────────────────────────────

class ExtractResponse(BaseModel):
    text: str
    source_type: str
    title: Optional[str] = None
    char_count: int
    summary: Optional[str] = None  # LLM-processed summary


@app.post("/extract/file", response_model=ExtractResponse)
async def extract_file(file: UploadFile = File(...)):
    """Extract text from uploaded files (PDF, TXT, MD, etc.) and process with Claude."""
    filename = file.filename or "unknown"
    content = await file.read()
    extracted = ""

    if filename.lower().endswith(".pdf"):
        try:
            from PyPDF2 import PdfReader

            reader = PdfReader(io.BytesIO(content))
            pages_text = []
            for page in reader.pages:
                text = page.extract_text()
                if text:
                    pages_text.append(text)
            extracted = "\n\n".join(pages_text)
            if not extracted.strip():
                raise HTTPException(
                    status_code=422,
                    detail="PDF appears to be image-based (no extractable text). Try a text-based PDF.",
                )
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=422, detail=f"Failed to parse PDF: {e}")

    elif filename.lower().endswith((".txt", ".md", ".markdown", ".text", ".csv")):
        try:
            extracted = content.decode("utf-8", errors="replace")
        except Exception as e:
            raise HTTPException(status_code=422, detail=f"Failed to read file: {e}")

    elif filename.lower().endswith((".json", ".jsonl")):
        try:
            extracted = content.decode("utf-8", errors="replace")
        except Exception as e:
            raise HTTPException(status_code=422, detail=f"Failed to read JSON: {e}")

    elif filename.lower().endswith(".docx"):
        try:
            from docx import Document

            doc = Document(io.BytesIO(content))
            paragraphs = []
            for para in doc.paragraphs:
                text = para.text.strip()
                if text:
                    paragraphs.append(text)
            # Also extract text from tables
            for table in doc.tables:
                for row in table.rows:
                    row_text = " | ".join(
                        cell.text.strip() for cell in row.cells if cell.text.strip()
                    )
                    if row_text:
                        paragraphs.append(row_text)
            extracted = "\n\n".join(paragraphs)
            if not extracted.strip():
                raise HTTPException(
                    status_code=422,
                    detail="DOCX file appears to have no extractable text content.",
                )
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=422, detail=f"Failed to parse DOCX: {e}")

    elif filename.lower().endswith(".xlsx"):
        try:
            from openpyxl import load_workbook

            wb = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
            sheets_text = []
            for sheet_name in wb.sheetnames:
                ws = wb[sheet_name]
                rows = []
                for row in ws.iter_rows(values_only=True):
                    row_vals = [
                        str(cell) if cell is not None else "" for cell in row
                    ]
                    if any(v.strip() for v in row_vals):
                        rows.append(" | ".join(row_vals))
                if rows:
                    sheets_text.append(f"### Sheet: {sheet_name}\n" + "\n".join(rows))
            wb.close()
            extracted = "\n\n".join(sheets_text)
            if not extracted.strip():
                raise HTTPException(
                    status_code=422,
                    detail="Spreadsheet appears to be empty.",
                )
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=422, detail=f"Failed to parse spreadsheet: {e}")

    else:
        try:
            extracted = content.decode("utf-8")
        except UnicodeDecodeError:
            raise HTTPException(
                status_code=422,
                detail=f"Unsupported file type: {filename}. Supported: PDF, DOCX, XLSX, TXT, MD, CSV, JSON.",
            )

    # Process with Claude
    try:
        summary = await process_with_claude(extracted, f"File: {filename}")
    except Exception as e:
        summary = _fallback_summary(extracted, f"File: {filename}")
        print(f"[WARN] Claude processing failed for {filename}: {e}")

    # Determine source type
    lower = filename.lower()
    if lower.endswith(".pdf"):
        source_type = "pdf"
    elif lower.endswith(".docx"):
        source_type = "docx"
    elif lower.endswith(".xlsx"):
        source_type = "xlsx"
    else:
        source_type = "text"

    return ExtractResponse(
        text=extracted,
        source_type=source_type,
        title=filename,
        char_count=len(extracted),
        summary=summary,
    )


class YouTubeRequest(BaseModel):
    url: str


@app.post("/extract/youtube", response_model=ExtractResponse)
async def extract_youtube(req: YouTubeRequest):
    """Extract transcript from a YouTube video URL and process with Claude."""
    video_id = None
    patterns = [
        r"(?:v=|/v/|youtu\.be/)([a-zA-Z0-9_-]{11})",
        r"(?:embed/)([a-zA-Z0-9_-]{11})",
        r"^([a-zA-Z0-9_-]{11})$",
    ]
    for pattern in patterns:
        match = re.search(pattern, req.url)
        if match:
            video_id = match.group(1)
            break

    if not video_id:
        raise HTTPException(
            status_code=400,
            detail="Could not extract YouTube video ID. Paste a valid YouTube URL.",
        )

    try:
        from youtube_transcript_api import YouTubeTranscriptApi

        ytt_api = YouTubeTranscriptApi()
        transcript_list = ytt_api.fetch(video_id)

        lines = []
        for entry in transcript_list:
            text = entry.text.strip()
            if text:
                lines.append(text)

        full_text = " ".join(lines)

        if not full_text.strip():
            raise HTTPException(
                status_code=422,
                detail="No transcript available for this video. It may not have captions.",
            )

        # Process with Claude
        try:
            summary = await process_with_claude(
                full_text, f"YouTube Video: {video_id}"
            )
        except Exception as e:
            summary = _fallback_summary(full_text, f"YouTube Video: {video_id}")
            print(f"[WARN] Claude processing failed for YouTube {video_id}: {e}")

        return ExtractResponse(
            text=full_text,
            source_type="youtube",
            title=f"YouTube: {video_id}",
            char_count=len(full_text),
            summary=summary,
        )

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=422,
            detail=f"Failed to fetch YouTube transcript: {e}. The video may not have captions enabled.",
        )


class URLRequest(BaseModel):
    url: str


@app.post("/extract/url", response_model=ExtractResponse)
async def extract_url(req: URLRequest):
    """Fetch and extract text content from a web URL, then process with Claude."""
    import urllib.request
    from html.parser import HTMLParser

    class TextExtractor(HTMLParser):
        def __init__(self):
            super().__init__()
            self.text_parts: list[str] = []
            self._skip = False
            self._skip_tags = {"script", "style", "nav", "footer", "header"}

        def handle_starttag(self, tag, attrs):
            if tag in self._skip_tags:
                self._skip = True

        def handle_endtag(self, tag):
            if tag in self._skip_tags:
                self._skip = False
            if tag in ("p", "div", "br", "h1", "h2", "h3", "h4", "li"):
                self.text_parts.append("\n")

        def handle_data(self, data):
            if not self._skip:
                self.text_parts.append(data.strip())

    try:
        request = urllib.request.Request(
            req.url,
            headers={"User-Agent": "PodcastStudio/1.0"},
        )
        with urllib.request.urlopen(request, timeout=10) as response:
            html = response.read().decode("utf-8", errors="replace")

        extractor = TextExtractor()
        extractor.feed(html)
        text = " ".join(extractor.text_parts)
        # Collapse whitespace
        text = re.sub(r"\s+", " ", text).strip()

        if not text:
            raise HTTPException(status_code=422, detail="No text content found at URL.")

        # Truncate very long pages
        if len(text) > 50000:
            text = text[:50000] + "\n\n[Truncated — showing first 50,000 characters]"

        # Process with Claude
        try:
            summary = await process_with_claude(text, f"Web Article: {req.url}")
        except Exception as e:
            summary = _fallback_summary(text, f"Web Article: {req.url}")
            print(f"[WARN] Claude processing failed for URL {req.url}: {e}")

        return ExtractResponse(
            text=text,
            source_type="web",
            title=req.url,
            char_count=len(text),
            summary=summary,
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=422, detail=f"Failed to fetch URL: {e}")


# ── Standalone processing endpoint ────────────────────────────────

class ProcessRequest(BaseModel):
    text: str
    source_label: str = "Uploaded content"


class ProcessResponse(BaseModel):
    summary: str
    input_chars: int


@app.post("/extract/process", response_model=ProcessResponse)
async def process_source(req: ProcessRequest):
    """
    Process raw text with Claude to create a structured podcast briefing.
    Use this if you already have raw text and just need interpretation.
    """
    if not req.text.strip():
        raise HTTPException(status_code=400, detail="No text provided to process")

    try:
        summary = await process_with_claude(req.text, req.source_label)
        return ProcessResponse(
            summary=summary,
            input_chars=len(req.text),
        )
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Claude processing failed: {e}",
        )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8090)

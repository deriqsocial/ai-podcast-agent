/* ================================================================
   Shared TypeScript interfaces for the Podcast Studio
   ================================================================ */

// ── Phases ──────────────────────────────────────────────────────
export type ShowPhase = "pre-show" | "live" | "post-show";

// ── Rundown ─────────────────────────────────────────────────────
export interface RundownSegment {
  id: string;
  title: string;
  description: string;
  targetMinutes: number;
  status: "upcoming" | "active" | "completed";
}

// ── Episode metadata ────────────────────────────────────────────
export interface EpisodeMeta {
  title: string;
  description: string;
  guests: string[];
  tags: string[];
}

// ── Data-channel message payloads ───────────────────────────────

/** Frontend → Agent: private whisper to Nova */
export interface WhisperPayload {
  text: string;
  timestamp: number;
}

/** Frontend → Agent: push context/facts */
export interface ContextPayload {
  text: string;
  label?: string;
  timestamp: number;
}

/** Frontend → Agent: rundown update */
export interface RundownPayload {
  segments: RundownSegment[];
  activeSegmentId: string | null;
}

/** Frontend → Agent: dynamics (energy, verbosity, etc.) */
export interface DynamicsPayload {
  energy: number;       // 1-10
  verbosity: number;    // 1-10 (concise ↔ detailed)
  opinionStrength: number; // 1-10
}

/** Pre-show source collected before going live */
export interface PreShowSource {
  id: string;
  title: string;
  type: string;
  charCount: number;
  timestamp: number;
  /** Claude-processed summary (or raw text fallback) */
  processedText: string;
  preview: string;
  hasSummary: boolean;
}

/** Frontend → Agent: pre-show briefing packet */
export interface BriefingPayload {
  episode: EpisodeMeta;
  context: string;
  rundown: RundownSegment[];
  dynamics: DynamicsPayload;
  voiceId: string;
  /** Claude model to use for the agent LLM */
  modelId: string;
  /** Processed source texts collected during pre-show */
  sources?: string[];
}

/** Agent → Frontend: transcript line */
export interface TranscriptEntry {
  id: string;
  speaker: string;
  text: string;
  timestamp: number;
  isFinal: boolean;
}

/** Agent → Frontend: usage/cost info */
export interface UsagePayload {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  modelId: string;
}

/** Agent → Frontend: status update */
export interface AgentStatusPayload {
  state: "idle" | "listening" | "thinking" | "speaking";
  message?: string;
}

/** Agent → Frontend: current segment */
export interface SegmentPayload {
  activeSegmentId: string;
  elapsedSeconds: number;
}

// ── Topic constants ──────────────────────────────────────────────
export const TOPICS = {
  // Frontend → Agent
  WHISPER: "studio.whisper",
  CONTEXT: "studio.context",
  RUNDOWN: "studio.rundown",
  DYNAMICS: "studio.dynamics",
  BRIEFING: "studio.briefing",
  CONTROL: "studio.control",
  // Agent → Frontend
  TRANSCRIPT: "agent.transcript",
  USAGE: "agent.usage",
  STATUS: "agent.status",
  SEGMENT: "agent.segment",
} as const;

// ── Voice options ────────────────────────────────────────────────
export interface VoiceOption {
  id: string;
  name: string;
  description: string;
}

export const VOICE_OPTIONS: VoiceOption[] = [
  { id: "pFZP5JQG7iQjIQuC4Bku", name: "Lily", description: "Warm, conversational female" },
  { id: "TX3LPaxmHKxFdv7VOQHJ", name: "Liam", description: "Friendly male" },
  { id: "bIHbv24MWmeRgasZH58o", name: "Will", description: "Neutral male" },
];

// ── LLM model options ─────────────────────────────────────────────
export interface ModelOption {
  id: string;
  name: string;
  description: string;
}

export const MODEL_OPTIONS: ModelOption[] = [
  { id: "claude-sonnet-4-6", name: "Claude Sonnet 4.6", description: "Fast, balanced (recommended)" },
  { id: "claude-sonnet-4-5-20250514", name: "Claude Sonnet 4.5", description: "Previous generation" },
  { id: "claude-haiku-4-5-20251001", name: "Claude Haiku 4.5", description: "Fastest, lightweight" },
  { id: "claude-opus-4-6", name: "Claude Opus 4.6", description: "Most capable, slower" },
];

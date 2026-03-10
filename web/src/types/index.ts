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

/** Frontend → Agent: pre-show briefing packet */
export interface BriefingPayload {
  episode: EpisodeMeta;
  context: string;
  rundown: RundownSegment[];
  dynamics: DynamicsPayload;
  voiceId: string;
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

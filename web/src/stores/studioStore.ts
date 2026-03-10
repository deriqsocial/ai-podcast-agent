import { create } from "zustand";
import type { TranscriptEntry, UsagePayload } from "../types";

interface StudioState {
  // ── Connection ──
  isConnected: boolean;
  setConnected: (v: boolean) => void;

  // ── Recording / Timer ──
  isRecording: boolean;
  setRecording: (v: boolean) => void;
  isPaused: boolean;
  setPaused: (v: boolean) => void;
  pausedDuration: number;  // total ms spent paused
  lastPauseStart: number | null;
  startTime: number | null;
  setStartTime: (t: number | null) => void;

  // ── Transcript ──
  transcript: TranscriptEntry[];
  addTranscriptEntry: (entry: TranscriptEntry) => void;
  updateTranscriptEntry: (id: string, patch: Partial<TranscriptEntry>) => void;
  clearTranscript: () => void;

  // ── Usage tracking ──
  usage: UsagePayload;
  setUsage: (u: UsagePayload) => void;

  // ── Agent status ──
  agentState: "idle" | "listening" | "thinking" | "speaking";
  setAgentState: (s: "idle" | "listening" | "thinking" | "speaking") => void;
  agentReady: boolean;
  setAgentReady: (v: boolean) => void;

  // ── Active segment ──
  activeSegmentId: string | null;
  setActiveSegmentId: (id: string | null) => void;

  // ── Whisper history ──
  whisperHistory: { text: string; timestamp: number }[];
  addWhisper: (text: string) => void;

  // ── Context feed history ──
  contextHistory: { text: string; label?: string; timestamp: number }[];
  addContext: (text: string, label?: string) => void;

  // ── Audio recording ──
  audioBlob: Blob | null;
  setAudioBlob: (blob: Blob | null) => void;

  // ── Reset ──
  resetStudio: () => void;
}

const DEFAULT_USAGE: UsagePayload = {
  inputTokens: 0,
  outputTokens: 0,
  totalTokens: 0,
  estimatedCostUsd: 0,
  modelId: "",
};

export const useStudioStore = create<StudioState>()((set) => ({
  isConnected: false,
  setConnected: (v) => set({ isConnected: v }),

  isRecording: false,
  setRecording: (v) => set({ isRecording: v }),
  isPaused: false,
  setPaused: (v) =>
    set((s) => {
      if (v && !s.isPaused) {
        // Pausing now
        return { isPaused: true, lastPauseStart: Date.now() };
      } else if (!v && s.isPaused && s.lastPauseStart) {
        // Resuming — add paused duration
        return {
          isPaused: false,
          pausedDuration: s.pausedDuration + (Date.now() - s.lastPauseStart),
          lastPauseStart: null,
        };
      }
      return { isPaused: v };
    }),
  pausedDuration: 0,
  lastPauseStart: null,
  startTime: null,
  setStartTime: (t) => set({ startTime: t, pausedDuration: 0, lastPauseStart: null }),

  transcript: [],
  addTranscriptEntry: (entry) =>
    set((s) => ({ transcript: [...s.transcript, entry] })),
  updateTranscriptEntry: (id, patch) =>
    set((s) => ({
      transcript: s.transcript.map((e) =>
        e.id === id ? { ...e, ...patch } : e
      ),
    })),
  clearTranscript: () => set({ transcript: [] }),

  usage: { ...DEFAULT_USAGE },
  setUsage: (u) => set({ usage: u }),

  agentState: "idle",
  setAgentState: (s) => set({ agentState: s }),
  agentReady: false,
  setAgentReady: (v) => set({ agentReady: v }),

  activeSegmentId: null,
  setActiveSegmentId: (id) => set({ activeSegmentId: id }),

  whisperHistory: [],
  addWhisper: (text) =>
    set((s) => ({
      whisperHistory: [...s.whisperHistory, { text, timestamp: Date.now() }],
    })),

  contextHistory: [],
  addContext: (text, label) =>
    set((s) => ({
      contextHistory: [
        ...s.contextHistory,
        { text, label, timestamp: Date.now() },
      ],
    })),

  audioBlob: null,
  setAudioBlob: (blob) => set({ audioBlob: blob }),

  resetStudio: () =>
    set({
      isConnected: false,
      isRecording: false,
      isPaused: false,
      pausedDuration: 0,
      lastPauseStart: null,
      startTime: null,
      transcript: [],
      usage: { ...DEFAULT_USAGE },
      agentState: "idle",
      agentReady: false,
      activeSegmentId: null,
      whisperHistory: [],
      contextHistory: [],
      audioBlob: null,
    }),
}));

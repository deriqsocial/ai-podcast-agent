import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type {
  ShowPhase,
  EpisodeMeta,
  RundownSegment,
  DynamicsPayload,
} from "../types";

interface ShowState {
  // ── Phase ──
  phase: ShowPhase;
  setPhase: (p: ShowPhase) => void;

  // ── Episode metadata ──
  episode: EpisodeMeta;
  setEpisode: (e: Partial<EpisodeMeta>) => void;

  // ── Rundown ──
  rundown: RundownSegment[];
  setRundown: (segments: RundownSegment[]) => void;
  addSegment: (segment: RundownSegment) => void;
  removeSegment: (id: string) => void;
  updateSegment: (id: string, patch: Partial<RundownSegment>) => void;

  // ── Dynamics ──
  dynamics: DynamicsPayload;
  setDynamics: (d: Partial<DynamicsPayload>) => void;

  // ── Briefing context ──
  briefingContext: string;
  setBriefingContext: (ctx: string) => void;

  // ── Voice ──
  voiceId: string;
  setVoiceId: (id: string) => void;

  // ── Reset ──
  resetShow: () => void;
}

const DEFAULT_DYNAMICS: DynamicsPayload = {
  energy: 5,
  verbosity: 5,
  opinionStrength: 5,
};

const DEFAULT_EPISODE: EpisodeMeta = {
  title: "",
  description: "",
  guests: [],
  tags: [],
};

export const useShowStore = create<ShowState>()(
  persist(
    (set) => ({
      phase: "pre-show",
      setPhase: (phase) => set({ phase }),

      episode: { ...DEFAULT_EPISODE },
      setEpisode: (e) =>
        set((s) => ({ episode: { ...s.episode, ...e } })),

      rundown: [],
      setRundown: (segments) => set({ rundown: segments }),
      addSegment: (segment) =>
        set((s) => ({ rundown: [...s.rundown, segment] })),
      removeSegment: (id) =>
        set((s) => ({ rundown: s.rundown.filter((seg) => seg.id !== id) })),
      updateSegment: (id, patch) =>
        set((s) => ({
          rundown: s.rundown.map((seg) =>
            seg.id === id ? { ...seg, ...patch } : seg
          ),
        })),

      dynamics: { ...DEFAULT_DYNAMICS },
      setDynamics: (d) =>
        set((s) => ({ dynamics: { ...s.dynamics, ...d } })),

      briefingContext: "",
      setBriefingContext: (ctx) => set({ briefingContext: ctx }),

      voiceId: "pFZP5JQG7iQjIQuC4Bku", // Lily default
      setVoiceId: (id) => set({ voiceId: id }),

      resetShow: () =>
        set({
          phase: "pre-show",
          episode: { ...DEFAULT_EPISODE },
          rundown: [],
          dynamics: { ...DEFAULT_DYNAMICS },
          briefingContext: "",
          voiceId: "pFZP5JQG7iQjIQuC4Bku",
        }),
    }),
    {
      name: "podcast-show-store",
      storage: createJSONStorage(() => sessionStorage),
    }
  )
);

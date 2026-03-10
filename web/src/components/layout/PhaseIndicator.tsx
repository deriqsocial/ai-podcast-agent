import type { ShowPhase } from "../../types";
import { useShowStore } from "../../stores/showStore";

const PHASES: { key: ShowPhase; label: string }[] = [
  { key: "pre-show", label: "Pre-Show" },
  { key: "live", label: "Live Studio" },
  { key: "post-show", label: "Post-Show" },
];

export function PhaseIndicator() {
  const current = useShowStore((s) => s.phase);
  const setPhase = useShowStore((s) => s.setPhase);

  return (
    <div className="flex items-center gap-1">
      {PHASES.map((p, i) => (
        <div key={p.key} className="flex items-center gap-1">
          <button
            onClick={() => setPhase(p.key)}
            className={`
              px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer
              ${
                p.key === current
                  ? "bg-accent text-white"
                  : "bg-surface-800 text-surface-500 hover:text-surface-300 hover:bg-surface-700"
              }
            `}
          >
            {p.label}
          </button>
          {i < PHASES.length - 1 && (
            <div className="w-4 h-px bg-surface-700" />
          )}
        </div>
      ))}
    </div>
  );
}

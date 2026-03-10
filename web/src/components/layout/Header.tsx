import { useShowStore } from "../../stores/showStore";
import { PhaseIndicator } from "./PhaseIndicator";

export function Header() {
  const episode = useShowStore((s) => s.episode);
  const phase = useShowStore((s) => s.phase);

  return (
    <header className="flex items-center justify-between px-6 py-3 bg-surface-900 border-b border-surface-800">
      {/* Left: Logo + title */}
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-accent flex items-center justify-center font-bold text-white text-sm">
          P
        </div>
        <div>
          <h1 className="text-sm font-semibold text-surface-300">
            Podcast Studio
          </h1>
          {episode.title && phase !== "pre-show" && (
            <p className="text-xs text-surface-500 truncate max-w-[200px]">
              {episode.title}
            </p>
          )}
        </div>
      </div>

      {/* Center: Phase indicator */}
      <PhaseIndicator />

      {/* Right: placeholder for future controls */}
      <div className="w-32" />
    </header>
  );
}

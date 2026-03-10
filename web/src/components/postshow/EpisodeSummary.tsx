import { useShowStore } from "../../stores/showStore";
import { useStudioStore } from "../../stores/studioStore";
import { formatTime } from "../../lib/formatters";

export function EpisodeSummary() {
  const episode = useShowStore((s) => s.episode);
  const rundown = useShowStore((s) => s.rundown);
  const startTime = useStudioStore((s) => s.startTime);
  const transcript = useStudioStore((s) => s.transcript);

  const finalEntries = transcript.filter((e) => e.isFinal);
  const duration = startTime
    ? Math.floor((Date.now() - startTime) / 1000)
    : 0;

  const completedSegments = rundown.filter((s) => s.status === "completed");

  return (
    <div className="space-y-5">
      <h3 className="text-sm font-semibold text-surface-300">
        Episode Summary
      </h3>

      {/* Episode info card */}
      <div className="p-4 rounded-lg bg-surface-800 border border-surface-700 space-y-3">
        <h4 className="text-base font-semibold text-surface-300">
          {episode.title || "Untitled Episode"}
        </h4>
        {episode.description && (
          <p className="text-xs text-surface-500">{episode.description}</p>
        )}

        {/* Stats grid */}
        <div className="grid grid-cols-3 gap-3 pt-2">
          <div className="text-center">
            <p className="text-lg font-mono text-surface-300">
              {formatTime(duration)}
            </p>
            <p className="text-[10px] text-surface-500 uppercase">Duration</p>
          </div>
          <div className="text-center">
            <p className="text-lg font-mono text-surface-300">
              {finalEntries.length}
            </p>
            <p className="text-[10px] text-surface-500 uppercase">
              Transcript Lines
            </p>
          </div>
          <div className="text-center">
            <p className="text-lg font-mono text-surface-300">
              {completedSegments.length}/{rundown.length}
            </p>
            <p className="text-[10px] text-surface-500 uppercase">
              Segments Done
            </p>
          </div>
        </div>
      </div>

      {/* Guests */}
      {episode.guests.length > 0 && (
        <div>
          <p className="text-xs text-surface-500 mb-2">Guests</p>
          <div className="flex flex-wrap gap-2">
            {episode.guests.map((g) => (
              <span
                key={g}
                className="px-2.5 py-1 rounded-full bg-surface-800 text-xs text-surface-400"
              >
                {g}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Tags */}
      {episode.tags.length > 0 && (
        <div>
          <p className="text-xs text-surface-500 mb-2">Tags</p>
          <div className="flex flex-wrap gap-2">
            {episode.tags.map((t) => (
              <span
                key={t}
                className="px-2.5 py-1 rounded-full bg-accent-dim/40 text-xs text-accent"
              >
                #{t}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

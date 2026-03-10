import { useShowStore } from "../../stores/showStore";
import { useStudioStore } from "../../stores/studioStore";
import { TOPICS, type RundownPayload } from "../../types";

interface Props {
  sendMessage: (topic: string, payload: RundownPayload) => void;
}

export function RundownTracker({ sendMessage }: Props) {
  const rundown = useShowStore((s) => s.rundown);
  const updateSegment = useShowStore((s) => s.updateSegment);
  const activeSegmentId = useStudioStore((s) => s.activeSegmentId);

  const handleActivate = (segmentId: string) => {
    // Mark previous active as completed, mark new as active
    const updatedSegments = rundown.map((seg) => {
      if (seg.id === segmentId) return { ...seg, status: "active" as const };
      if (seg.status === "active") return { ...seg, status: "completed" as const };
      return seg;
    });

    // Update local store
    updatedSegments.forEach((seg) => {
      updateSegment(seg.id, { status: seg.status });
    });

    // Send to agent
    sendMessage(TOPICS.RUNDOWN, {
      segments: updatedSegments,
      activeSegmentId: segmentId,
    });
  };

  const handleComplete = (segmentId: string) => {
    updateSegment(segmentId, { status: "completed" });

    const updatedSegments = rundown.map((seg) =>
      seg.id === segmentId ? { ...seg, status: "completed" as const } : seg
    );

    sendMessage(TOPICS.RUNDOWN, {
      segments: updatedSegments,
      activeSegmentId: activeSegmentId,
    });
  };

  if (rundown.length === 0) {
    return (
      <div className="text-sm text-surface-600 text-center py-8">
        No rundown set. Add segments in Pre-Show.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-[10px] text-surface-500 mb-1">
        Track segment progress during the show.
      </p>
      {rundown.map((seg) => (
        <div
          key={seg.id}
          className={`
            flex items-center gap-3 px-3 py-2.5 rounded-lg border transition-all
            ${
              seg.status === "active"
                ? "bg-accent-dim/30 border-accent/40"
                : seg.status === "completed"
                ? "bg-surface-800/30 border-surface-800 opacity-60"
                : "bg-surface-800/50 border-surface-800"
            }
          `}
        >
          {/* Status dot */}
          <div
            className={`w-2 h-2 rounded-full shrink-0 ${
              seg.status === "active"
                ? "bg-accent animate-pulse-record"
                : seg.status === "completed"
                ? "bg-surface-600"
                : "bg-surface-500"
            }`}
          />

          {/* Segment info */}
          <div className="flex-1 min-w-0">
            <p
              className={`text-sm font-medium truncate ${
                seg.status === "completed"
                  ? "text-surface-600 line-through"
                  : "text-surface-300"
              }`}
            >
              {seg.title}
            </p>
            <p className="text-[10px] text-surface-600">
              {seg.targetMinutes} min
            </p>
          </div>

          {/* Actions */}
          {seg.status === "upcoming" && (
            <button
              onClick={() => handleActivate(seg.id)}
              className="text-[10px] text-accent hover:text-accent-hover px-2 py-0.5 rounded bg-surface-800 transition-colors"
            >
              Start
            </button>
          )}
          {seg.status === "active" && (
            <button
              onClick={() => handleComplete(seg.id)}
              className="text-[10px] text-warning hover:text-yellow-400 px-2 py-0.5 rounded bg-surface-800 transition-colors"
            >
              Done
            </button>
          )}
          {seg.status === "completed" && (
            <span className="text-[10px] text-surface-600">✓</span>
          )}
        </div>
      ))}
    </div>
  );
}

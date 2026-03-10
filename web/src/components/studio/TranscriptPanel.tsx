import { useEffect } from "react";
import { useStudioStore } from "../../stores/studioStore";
import { useAutoScroll } from "../../hooks/useTranscript";
import { formatTime } from "../../lib/formatters";

const SPEAKER_COLORS: Record<string, string> = {
  Nova: "text-accent",
  default: "text-info",
};

function getSpeakerColor(name: string): string {
  return SPEAKER_COLORS[name] || SPEAKER_COLORS.default;
}

export function TranscriptPanel() {
  const transcript = useStudioStore((s) => s.transcript);
  const startTime = useStudioStore((s) => s.startTime);
  const { containerRef, handleScroll, scrollToBottom, forceScrollToBottom } =
    useAutoScroll();

  // Auto-scroll when new entries arrive
  useEffect(() => {
    scrollToBottom();
  }, [transcript.length, scrollToBottom]);

  const getRelativeTime = (timestamp: number) => {
    if (!startTime) return "00:00";
    return formatTime(Math.floor((timestamp - startTime) / 1000));
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-surface-800">
        <h2 className="text-xs font-semibold text-surface-500 uppercase tracking-wider">
          Live Transcript
        </h2>
        <button
          onClick={forceScrollToBottom}
          className="text-[10px] text-surface-500 hover:text-surface-300 transition-colors px-2 py-0.5 rounded bg-surface-800"
        >
          ↓ Latest
        </button>
      </div>

      {/* Transcript body */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto p-4 space-y-3"
      >
        {transcript.length === 0 ? (
          <div className="text-sm text-surface-600 text-center py-12">
            Transcript will appear here when the show starts…
          </div>
        ) : (
          transcript
            .filter((e) => e.isFinal)
            .map((entry) => (
              <div key={entry.id} className="flex gap-3 group">
                {/* Timestamp */}
                <span className="text-[10px] font-mono text-surface-600 pt-0.5 shrink-0 w-10">
                  {getRelativeTime(entry.timestamp)}
                </span>

                {/* Content */}
                <div className="min-w-0">
                  <span
                    className={`text-xs font-semibold ${getSpeakerColor(
                      entry.speaker
                    )}`}
                  >
                    {entry.speaker}
                  </span>
                  <p className="text-sm text-surface-300 leading-relaxed mt-0.5">
                    {entry.text}
                  </p>
                </div>
              </div>
            ))
        )}
      </div>
    </div>
  );
}

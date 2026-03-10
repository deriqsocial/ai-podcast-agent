import { useState, useCallback } from "react";
import { useStudioStore } from "../../stores/studioStore";
import { formatTime } from "../../lib/formatters";

export function TranscriptReview() {
  const transcript = useStudioStore((s) => s.transcript);
  const startTime = useStudioStore((s) => s.startTime);
  const [copied, setCopied] = useState(false);

  const finalEntries = transcript.filter((e) => e.isFinal);

  const getRelativeTime = (timestamp: number) => {
    if (!startTime) return "00:00";
    return formatTime(Math.floor((timestamp - startTime) / 1000));
  };

  /** Copy entire transcript to clipboard as plain text */
  const handleCopyAll = useCallback(async () => {
    if (finalEntries.length === 0) return;

    const lines = finalEntries.map((entry) => {
      const ts = getRelativeTime(entry.timestamp);
      return `[${ts}] ${entry.speaker}: ${entry.text}`;
    });

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for older browsers
      const textarea = document.createElement("textarea");
      textarea.value = lines.join("\n");
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [finalEntries, startTime]);

  if (finalEntries.length === 0) {
    return (
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-surface-300">
          Full Transcript
        </h3>
        <div className="text-sm text-surface-600 text-center py-12">
          No transcript recorded. Start a session with Nova and the transcript
          will appear here after you end the show.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-surface-300">
          Full Transcript
        </h3>
        <div className="flex items-center gap-2">
          <span className="text-xs text-surface-500">
            {finalEntries.length} entries
          </span>
          <button
            onClick={handleCopyAll}
            className="px-2.5 py-1 rounded-md text-[11px] font-medium transition-all
              bg-surface-800 hover:bg-surface-700 text-surface-400 hover:text-surface-300
              border border-surface-700"
          >
            {copied ? "✓ Copied!" : "Copy All"}
          </button>
        </div>
      </div>

      <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2">
        {finalEntries.map((entry) => (
          <div key={entry.id} className="flex gap-3 group">
            <span className="text-[10px] font-mono text-surface-600 pt-0.5 shrink-0 w-12">
              {getRelativeTime(entry.timestamp)}
            </span>
            <div className="min-w-0 flex-1">
              <span
                className={`text-xs font-semibold ${
                  entry.speaker.toLowerCase().includes("nova")
                    ? "text-accent"
                    : "text-info"
                }`}
              >
                {entry.speaker}
              </span>
              <p className="text-sm text-surface-300 leading-relaxed mt-0.5">
                {entry.text}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

import { useCallback } from "react";
import { useShowStore } from "../../stores/showStore";
import { useStudioStore } from "../../stores/studioStore";
import { TranscriptReview } from "./TranscriptReview";
import { EpisodeSummary } from "./EpisodeSummary";
import { CostBreakdown } from "./CostBreakdown";

export function PostShowView() {
  const setPhase = useShowStore((s) => s.setPhase);
  const resetShow = useShowStore((s) => s.resetShow);
  const resetStudio = useStudioStore((s) => s.resetStudio);
  const audioBlob = useStudioStore((s) => s.audioBlob);
  const transcript = useStudioStore((s) => s.transcript);
  const startTime = useStudioStore((s) => s.startTime);
  const episodeTitle = useShowStore((s) => s.episode.title);

  const handleNewEpisode = () => {
    resetShow();
    resetStudio();
  };

  const handleBackToStudio = () => {
    setPhase("live");
  };

  /** Download the recorded audio as a .webm file */
  const handleDownloadAudio = useCallback(() => {
    if (!audioBlob) return;
    const url = URL.createObjectURL(audioBlob);
    const a = document.createElement("a");
    const safeName = (episodeTitle || "recording").replace(/[^a-zA-Z0-9-_ ]/g, "").replace(/\s+/g, "-");
    a.href = url;
    a.download = `${safeName}-audio.webm`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [audioBlob, episodeTitle]);

  /** Export transcript as plain text */
  const handleExportTxt = useCallback(() => {
    const finalEntries = transcript.filter((e) => e.isFinal);
    if (finalEntries.length === 0) return;

    const lines = finalEntries.map((entry) => {
      const relSec = startTime ? Math.floor((entry.timestamp - startTime) / 1000) : 0;
      const mm = String(Math.floor(relSec / 60)).padStart(2, "0");
      const ss = String(relSec % 60).padStart(2, "0");
      return `[${mm}:${ss}] ${entry.speaker}: ${entry.text}`;
    });

    const blob = new Blob([lines.join("\n")], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeName = (episodeTitle || "transcript").replace(/[^a-zA-Z0-9-_ ]/g, "").replace(/\s+/g, "-");
    a.href = url;
    a.download = `${safeName}-transcript.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [transcript, startTime, episodeTitle]);

  /** Export transcript as JSON */
  const handleExportJson = useCallback(() => {
    const finalEntries = transcript.filter((e) => e.isFinal);
    if (finalEntries.length === 0) return;

    const data = finalEntries.map((entry) => ({
      speaker: entry.speaker,
      text: entry.text,
      timestamp: entry.timestamp,
      relativeSeconds: startTime ? Math.floor((entry.timestamp - startTime) / 1000) : 0,
    }));

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeName = (episodeTitle || "transcript").replace(/[^a-zA-Z0-9-_ ]/g, "").replace(/\s+/g, "-");
    a.href = url;
    a.download = `${safeName}-transcript.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [transcript, startTime, episodeTitle]);

  /** Export transcript as SRT subtitle format */
  const handleExportSrt = useCallback(() => {
    const finalEntries = transcript.filter((e) => e.isFinal);
    if (finalEntries.length === 0) return;

    const formatSrtTime = (totalSec: number) => {
      const h = String(Math.floor(totalSec / 3600)).padStart(2, "0");
      const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, "0");
      const s = String(Math.floor(totalSec % 60)).padStart(2, "0");
      return `${h}:${m}:${s},000`;
    };

    const srtLines = finalEntries.map((entry, i) => {
      const relSec = startTime ? Math.floor((entry.timestamp - startTime) / 1000) : 0;
      const endSec = i < finalEntries.length - 1 && startTime
        ? Math.floor((finalEntries[i + 1].timestamp - startTime) / 1000)
        : relSec + 5;
      return `${i + 1}\n${formatSrtTime(relSec)} --> ${formatSrtTime(endSec)}\n${entry.speaker}: ${entry.text}\n`;
    });

    const blob = new Blob([srtLines.join("\n")], { type: "text/srt" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeName = (episodeTitle || "transcript").replace(/[^a-zA-Z0-9-_ ]/g, "").replace(/\s+/g, "-");
    a.href = url;
    a.download = `${safeName}-subtitles.srt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [transcript, startTime, episodeTitle]);

  const hasAudio = !!audioBlob;
  const hasTranscript = transcript.filter((e) => e.isFinal).length > 0;
  const audioSizeMB = audioBlob ? (audioBlob.size / (1024 * 1024)).toFixed(1) : "0";

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-4xl mx-auto px-6 py-8 space-y-10">
        {/* Page header */}
        <div>
          <h2 className="text-xl font-bold text-surface-300">
            Post-Show Review
          </h2>
          <p className="text-sm text-surface-500 mt-1">
            Review your episode, download the recording, and export your transcript.
          </p>
        </div>

        {/* Export & Downloads Section */}
        <section className="p-5 rounded-xl bg-surface-900 border border-surface-800">
          <h3 className="text-sm font-semibold text-surface-300 mb-4">
            Export & Downloads
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Audio download card */}
            <div className="p-4 rounded-lg bg-surface-800 border border-surface-700 space-y-3">
              <div className="flex items-center gap-2">
                <span className="text-lg">🎙️</span>
                <div>
                  <p className="text-sm font-medium text-surface-300">Audio Recording</p>
                  <p className="text-[11px] text-surface-500">
                    {hasAudio ? `WebM format · ${audioSizeMB} MB` : "No audio recorded"}
                  </p>
                </div>
              </div>
              <button
                onClick={handleDownloadAudio}
                disabled={!hasAudio}
                className="w-full py-2 rounded-lg text-sm font-medium transition-colors
                  disabled:opacity-40 disabled:cursor-not-allowed
                  bg-accent hover:bg-accent-hover text-white"
              >
                {hasAudio ? "Download Audio" : "No Recording Available"}
              </button>
            </div>

            {/* Transcript export card */}
            <div className="p-4 rounded-lg bg-surface-800 border border-surface-700 space-y-3">
              <div className="flex items-center gap-2">
                <span className="text-lg">📝</span>
                <div>
                  <p className="text-sm font-medium text-surface-300">Transcript</p>
                  <p className="text-[11px] text-surface-500">
                    {hasTranscript
                      ? `${transcript.filter((e) => e.isFinal).length} entries`
                      : "No transcript recorded"}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handleExportTxt}
                  disabled={!hasTranscript}
                  className="flex-1 py-2 rounded-lg text-xs font-medium transition-colors
                    disabled:opacity-40 disabled:cursor-not-allowed
                    bg-surface-700 hover:bg-surface-600 text-surface-300"
                >
                  .TXT
                </button>
                <button
                  onClick={handleExportJson}
                  disabled={!hasTranscript}
                  className="flex-1 py-2 rounded-lg text-xs font-medium transition-colors
                    disabled:opacity-40 disabled:cursor-not-allowed
                    bg-surface-700 hover:bg-surface-600 text-surface-300"
                >
                  .JSON
                </button>
                <button
                  onClick={handleExportSrt}
                  disabled={!hasTranscript}
                  className="flex-1 py-2 rounded-lg text-xs font-medium transition-colors
                    disabled:opacity-40 disabled:cursor-not-allowed
                    bg-surface-700 hover:bg-surface-600 text-surface-300"
                >
                  .SRT
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Two-column layout */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Left: Summary + Cost */}
          <div className="space-y-8">
            <section className="p-5 rounded-xl bg-surface-900 border border-surface-800">
              <EpisodeSummary />
            </section>

            <section className="p-5 rounded-xl bg-surface-900 border border-surface-800">
              <CostBreakdown />
            </section>
          </div>

          {/* Right: Transcript */}
          <div>
            <section className="p-5 rounded-xl bg-surface-900 border border-surface-800">
              <TranscriptReview />
            </section>
          </div>
        </div>

        {/* Actions */}
        <div className="flex justify-center gap-4 pb-8">
          <button
            onClick={handleBackToStudio}
            className="px-6 py-2.5 rounded-xl bg-surface-800 hover:bg-surface-700 text-surface-300 text-sm font-medium
                       border border-surface-700 transition-colors"
          >
            ← Back to Studio
          </button>
          <button
            onClick={handleNewEpisode}
            className="px-6 py-2.5 rounded-xl bg-accent hover:bg-accent-hover text-white text-sm font-medium
                       transition-colors"
          >
            New Episode
          </button>
        </div>
      </div>
    </div>
  );
}

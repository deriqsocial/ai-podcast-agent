import { useEffect, useState } from "react";
import { useRoomContext } from "@livekit/components-react";
import { useStudioStore } from "../../stores/studioStore";
import { useShowStore } from "../../stores/showStore";
import { formatTime } from "../../lib/formatters";
import { encode } from "../../lib/dataMessages";
import { TOPICS } from "../../types";

export function ControlBar() {
  const room = useRoomContext();
  const isRecording = useStudioStore((s) => s.isRecording);
  const setRecording = useStudioStore((s) => s.setRecording);
  const isPaused = useStudioStore((s) => s.isPaused);
  const setPaused = useStudioStore((s) => s.setPaused);
  const startTime = useStudioStore((s) => s.startTime);
  const setStartTime = useStudioStore((s) => s.setStartTime);
  const pausedDuration = useStudioStore((s) => s.pausedDuration);
  const lastPauseStart = useStudioStore((s) => s.lastPauseStart);
  const isConnected = useStudioStore((s) => s.isConnected);
  const agentState = useStudioStore((s) => s.agentState);
  const setPhase = useShowStore((s) => s.setPhase);
  const episode = useShowStore((s) => s.episode);

  const [elapsed, setElapsed] = useState(0);

  // Timer tick — accounts for paused time
  useEffect(() => {
    if (!startTime) return;
    const interval = setInterval(() => {
      const now = Date.now();
      const currentPausedMs = isPaused && lastPauseStart ? now - lastPauseStart : 0;
      const totalPausedMs = pausedDuration + currentPausedMs;
      setElapsed(Math.floor((now - startTime - totalPausedMs) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, [startTime, isPaused, pausedDuration, lastPauseStart]);

  const handleGoLive = () => {
    setRecording(true);
    setStartTime(Date.now());
  };

  const handlePause = () => {
    setPaused(true);
    // Signal agent to detach audio (stop listening)
    room.localParticipant.publishData(
      encode({ action: "pause" }),
      { reliable: true, topic: TOPICS.CONTROL }
    );
  };

  const handleResume = () => {
    setPaused(false);
    // Signal agent to re-attach audio (start listening)
    room.localParticipant.publishData(
      encode({ action: "resume" }),
      { reliable: true, topic: TOPICS.CONTROL }
    );
  };

  const handleEndShow = () => {
    // Signal agent to stop, then disconnect
    room.localParticipant.publishData(
      encode({ action: "stop" }),
      { reliable: true, topic: TOPICS.CONTROL }
    );
    // Small delay to let the message send before disconnecting
    setTimeout(() => {
      room.disconnect();
    }, 300);
    setRecording(false);
    setPaused(false);
    setPhase("post-show");
  };

  const stateColor = {
    idle: "bg-surface-600",
    listening: "bg-info",
    thinking: "bg-warning",
    speaking: "bg-accent",
  }[agentState];

  return (
    <div className="flex items-center justify-between px-6 py-3 bg-surface-900 border-b border-surface-800">
      {/* Left: Timer + recording */}
      <div className="flex items-center gap-4">
        {isRecording && (
          <div className="flex items-center gap-2">
            {isPaused ? (
              <>
                <div className="w-2.5 h-2.5 rounded-full bg-warning" />
                <span className="text-xs font-mono text-warning uppercase tracking-wider">
                  PAUSED
                </span>
              </>
            ) : (
              <>
                <div className="w-2.5 h-2.5 rounded-full bg-danger animate-pulse-record" />
                <span className="text-xs font-mono text-danger uppercase tracking-wider">
                  LIVE
                </span>
              </>
            )}
          </div>
        )}
        <span className="text-lg font-mono text-surface-300 tabular-nums">
          {formatTime(elapsed)}
        </span>
      </div>

      {/* Center: Episode title */}
      <div className="text-sm text-surface-400 font-medium truncate max-w-[300px]">
        {episode.title || "Untitled Episode"}
      </div>

      {/* Right: Controls + status */}
      <div className="flex items-center gap-3">
        {/* Agent status */}
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${stateColor}`} />
          <span className="text-xs text-surface-500 capitalize">
            Nova: {agentState}
          </span>
        </div>

        {/* Connection status */}
        <div className="flex items-center gap-1.5">
          <div
            className={`w-2 h-2 rounded-full ${
              isConnected ? "bg-accent" : "bg-surface-600"
            }`}
          />
          <span className="text-xs text-surface-500">
            {isConnected ? "Connected" : "Disconnected"}
          </span>
        </div>

        {/* Go Live / Pause / Resume / End Show */}
        {!isRecording ? (
          <button
            onClick={handleGoLive}
            disabled={!isConnected}
            className="px-4 py-1.5 rounded-lg bg-accent hover:bg-accent-hover text-white text-sm font-medium
                       disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Go Live
          </button>
        ) : (
          <div className="flex items-center gap-2">
            {/* Pause / Resume */}
            {isPaused ? (
              <button
                onClick={handleResume}
                className="px-3 py-1.5 rounded-lg bg-accent hover:bg-accent-hover text-white text-sm font-medium transition-colors"
              >
                ▶ Resume
              </button>
            ) : (
              <button
                onClick={handlePause}
                className="px-3 py-1.5 rounded-lg bg-warning/20 hover:bg-warning/30 text-warning text-sm font-medium
                           transition-colors border border-warning/30"
              >
                ⏸ Pause
              </button>
            )}

            {/* End Show */}
            <button
              onClick={handleEndShow}
              className="px-3 py-1.5 rounded-lg bg-danger/20 hover:bg-danger/30 text-danger text-sm font-medium
                         transition-colors border border-danger/30"
            >
              End Show
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

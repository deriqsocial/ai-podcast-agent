import { useEffect, useRef } from "react";
import { useDataChannel } from "../../hooks/useDataChannel";
import { useAudioRecorder } from "../../hooks/useAudioRecorder";
import { useStudioStore } from "../../stores/studioStore";
import { useShowStore } from "../../stores/showStore";
import { TOPICS } from "../../types";
import type { BriefingPayload } from "../../types";
import { ControlBar } from "./ControlBar";
import { ParticipantPanel } from "./ParticipantPanel";
import { TranscriptPanel } from "./TranscriptPanel";
import { ProducerPanel } from "./ProducerPanel";

/**
 * Inner studio layout that lives inside LiveKitRoom so it can
 * access room context and data channel hooks.
 */
export function StudioInner() {
  const { sendMessage } = useDataChannel();
  const { startRecording, stopRecording, refreshSources } = useAudioRecorder();
  const isRecording = useStudioStore((s) => s.isRecording);
  const agentReady = useStudioStore((s) => s.agentReady);
  const wasRecordingRef = useRef(false);
  const briefingSentRef = useRef(false);

  // Start/stop audio recording when isRecording changes
  useEffect(() => {
    if (isRecording && !wasRecordingRef.current) {
      // Small delay to let audio elements mount
      const timer = setTimeout(() => {
        startRecording();
      }, 1500);
      wasRecordingRef.current = true;
      return () => clearTimeout(timer);
    } else if (!isRecording && wasRecordingRef.current) {
      stopRecording();
      wasRecordingRef.current = false;
    }
  }, [isRecording, startRecording, stopRecording]);

  // Periodically refresh audio sources to pick up new participants
  useEffect(() => {
    if (!isRecording) return;
    const interval = setInterval(refreshSources, 5000);
    return () => clearInterval(interval);
  }, [isRecording, refreshSources]);

  // Send the pre-show briefing packet once when the agent signals it's ready.
  // We wait for agentReady (set when we receive agent.status) instead of
  // isConnected, because the frontend connects before the agent joins the room
  // and data messages sent before the agent joins are lost.
  useEffect(() => {
    if (!agentReady || briefingSentRef.current) return;
    briefingSentRef.current = true;

    const { episode, briefingContext, rundown, dynamics, voiceId, modelId, sources } =
      useShowStore.getState();

    // Combine manual context + processed source texts
    const sourceTexts = sources.map((s) => s.processedText);
    const combinedContext = [briefingContext, ...sourceTexts]
      .filter(Boolean)
      .join("\n\n---\n\n");

    if (!combinedContext && !episode.title && rundown.length === 0) return;

    const briefing: BriefingPayload = {
      episode,
      context: combinedContext,
      rundown,
      dynamics,
      voiceId,
      modelId,
      sources: sourceTexts.length > 0 ? sourceTexts : undefined,
    };

    sendMessage(TOPICS.BRIEFING, briefing);
    console.log("[Studio] Briefing packet sent to agent");
  }, [agentReady, sendMessage]);

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Top control bar */}
      <ControlBar />

      {/* Three-column layout */}
      <div className="flex-1 flex min-h-0">
        {/* Left: Participants */}
        <div className="w-72 shrink-0 border-r border-surface-800 overflow-y-auto bg-surface-950">
          <ParticipantPanel />
        </div>

        {/* Center: Transcript */}
        <div className="flex-1 min-w-0 bg-surface-950">
          <TranscriptPanel />
        </div>

        {/* Right: Producer tools */}
        <div className="w-80 shrink-0 border-l border-surface-800 bg-surface-950">
          <ProducerPanel sendMessage={sendMessage} />
        </div>
      </div>
    </div>
  );
}

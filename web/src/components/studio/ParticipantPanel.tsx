import { useEffect, useState, useRef } from "react";
import {
  useParticipants,
  useIsSpeaking,
  useTrackMutedIndicator,
  AudioVisualizer,
  TrackRefContext,
  useLocalParticipant,
} from "@livekit/components-react";
import { Track } from "livekit-client";
import type { Participant } from "livekit-client";

/**
 * Real-time mic level bar that shows the user their audio is being captured.
 */
function MicLevelMeter({ participant }: { participant: Participant }) {
  const [level, setLevel] = useState(0);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const audioTrack = participant
      .getTrackPublications()
      .find((t) => t.source === Track.Source.Microphone);

    if (!audioTrack?.track?.mediaStream) return;

    const audioCtx = new AudioContext();
    const source = audioCtx.createMediaStreamSource(audioTrack.track.mediaStream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.5;
    source.connect(analyser);

    const dataArray = new Uint8Array(analyser.frequencyBinCount);

    const update = () => {
      analyser.getByteFrequencyData(dataArray);
      // Average of frequency bins, normalized 0-1
      const avg = dataArray.reduce((sum, v) => sum + v, 0) / dataArray.length / 255;
      setLevel(avg);
      rafRef.current = requestAnimationFrame(update);
    };
    rafRef.current = requestAnimationFrame(update);

    return () => {
      cancelAnimationFrame(rafRef.current);
      audioCtx.close();
    };
  }, [participant]);

  const barCount = 12;
  const activeBars = Math.round(level * barCount * 3); // scale up for visibility

  return (
    <div className="flex items-end gap-[2px] h-4">
      {Array.from({ length: barCount }).map((_, i) => (
        <div
          key={i}
          className={`w-1 rounded-sm transition-all duration-75 ${
            i < activeBars
              ? i < barCount * 0.6
                ? "bg-accent"
                : i < barCount * 0.85
                ? "bg-warning"
                : "bg-danger"
              : "bg-surface-700"
          }`}
          style={{ height: `${((i + 1) / barCount) * 100}%` }}
        />
      ))}
    </div>
  );
}

function ParticipantTile({ participant }: { participant: Participant }) {
  const isSpeaking = useIsSpeaking(participant);
  const { isMuted } = useTrackMutedIndicator({
    participant,
    source: Track.Source.Microphone,
  });

  const isAgent = participant.identity.includes("agent") || participant.name === "Nova";
  const displayName = participant.name || participant.identity;
  const isLocal = participant.isLocal;

  // Get audio track reference for visualizer
  const audioTrack = participant
    .getTrackPublications()
    .find((t) => t.source === Track.Source.Microphone);

  return (
    <div
      className={`
        relative p-4 rounded-xl bg-surface-800 border transition-all
        ${isSpeaking ? "border-accent animate-speaking" : "border-surface-700"}
      `}
    >
      {/* Avatar / Visualizer area */}
      <div className="flex items-center gap-3">
        {/* Avatar circle */}
        <div
          className={`
            w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0
            ${isAgent ? "bg-accent-dim text-accent" : "bg-surface-700 text-surface-300"}
            ${isSpeaking ? "ring-2 ring-accent ring-offset-1 ring-offset-surface-800" : ""}
          `}
        >
          {displayName.charAt(0).toUpperCase()}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-surface-300 truncate">
              {displayName}
            </span>
            {isAgent && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-accent-dim text-accent font-medium">
                AI
              </span>
            )}
            {isLocal && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface-700 text-surface-400 font-medium">
                You
              </span>
            )}
          </div>

          {/* Mute / Speaking indicator */}
          <div className="flex items-center gap-2 mt-0.5">
            {isMuted ? (
              <span className="text-[10px] text-danger">🔇 Muted</span>
            ) : isSpeaking ? (
              <span className="text-[10px] text-accent font-medium">🎙️ Speaking</span>
            ) : (
              <span className="text-[10px] text-surface-500">🎙️ Ready</span>
            )}
          </div>
        </div>

        {/* Mic level meter for the local participant */}
        {isLocal && !isMuted && <MicLevelMeter participant={participant} />}
      </div>

      {/* Audio Visualizer for remote participants */}
      {!isLocal && audioTrack?.track && !isMuted && (
        <div className="mt-3 h-8 rounded bg-surface-900 overflow-hidden">
          <TrackRefContext.Provider
            value={{
              participant,
              publication: audioTrack,
              source: Track.Source.Microphone,
            }}
          >
            <AudioVisualizer />
          </TrackRefContext.Provider>
        </div>
      )}
    </div>
  );
}

export function ParticipantPanel() {
  const participants = useParticipants();
  const { localParticipant } = useLocalParticipant();

  // Show a mic status tip for the local user
  const localAudioTrack = localParticipant
    ?.getTrackPublications()
    .find((t) => t.source === Track.Source.Microphone);
  const localHasAudio = !!localAudioTrack?.track;

  return (
    <div className="flex flex-col gap-3 p-4">
      <h2 className="text-xs font-semibold text-surface-500 uppercase tracking-wider">
        Participants ({participants.length})
      </h2>

      {/* Mic status banner */}
      {!localHasAudio && (
        <div className="px-3 py-2 rounded-lg bg-warning/10 border border-warning/20">
          <p className="text-[11px] text-warning font-medium">
            🎤 Microphone not detected
          </p>
          <p className="text-[10px] text-surface-400 mt-0.5">
            Allow microphone access in your browser to be heard.
          </p>
        </div>
      )}

      {participants.length === 0 ? (
        <div className="text-sm text-surface-600 text-center py-8">
          Waiting for participants…
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {participants.map((p) => (
            <ParticipantTile key={p.identity} participant={p} />
          ))}
        </div>
      )}
    </div>
  );
}

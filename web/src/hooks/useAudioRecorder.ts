import { useRef, useCallback } from "react";
import { useStudioStore } from "../stores/studioStore";

/**
 * Records all audio output from the LiveKit room using the
 * Web Audio API + MediaRecorder.
 *
 * We capture the RoomAudioRenderer's output by creating an
 * AudioContext destination and connecting all active audio tracks.
 * Falls back to capturing the default audio output via getDisplayMedia
 * or a simple approach of merging remote tracks.
 */
export function useAudioRecorder() {
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const destRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const sourcesRef = useRef<MediaStreamAudioSourceNode[]>([]);
  const setAudioBlob = useStudioStore((s) => s.setAudioBlob);

  /**
   * Start recording all audio elements on the page.
   * This captures the mixed output of all participants including Nova.
   */
  const startRecording = useCallback(() => {
    try {
      chunksRef.current = [];

      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;

      const dest = audioCtx.createMediaStreamDestination();
      destRef.current = dest;

      // Capture all <audio> elements on the page (LiveKit renders these)
      const audioElements = document.querySelectorAll("audio");
      audioElements.forEach((audioEl) => {
        if (audioEl.srcObject instanceof MediaStream) {
          try {
            const source = audioCtx.createMediaStreamSource(audioEl.srcObject);
            source.connect(dest);
            sourcesRef.current.push(source);
          } catch {
            // Some streams may not be connectable
          }
        }
      });

      // Also capture the local microphone if available
      const localAudio = document.querySelector("audio[data-lk-source='microphone']");
      if (!localAudio) {
        // Try getting mic directly
        navigator.mediaDevices.getUserMedia({ audio: true }).then((micStream) => {
          const micSource = audioCtx.createMediaStreamSource(micStream);
          micSource.connect(dest);
          sourcesRef.current.push(micSource);
        }).catch(() => {
          // Mic not available, that's fine
        });
      }

      // Determine best format
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";

      const recorder = new MediaRecorder(dest.stream, { mimeType });

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType });
        setAudioBlob(blob);
      };

      recorder.start(1000); // Collect data every second
      recorderRef.current = recorder;

      console.log("[AudioRecorder] Started recording", { mimeType, audioElements: audioElements.length });
    } catch (err) {
      console.error("[AudioRecorder] Failed to start recording:", err);
    }
  }, [setAudioBlob]);

  /**
   * Reconnect audio sources — call this periodically or when
   * new participants join to pick up new audio streams.
   */
  const refreshSources = useCallback(() => {
    const audioCtx = audioCtxRef.current;
    const dest = destRef.current;
    if (!audioCtx || !dest) return;

    const audioElements = document.querySelectorAll("audio");
    audioElements.forEach((audioEl) => {
      if (audioEl.srcObject instanceof MediaStream) {
        // Check if we already have this stream
        const alreadyConnected = sourcesRef.current.some((s) => {
          try {
            return s.mediaStream === audioEl.srcObject;
          } catch {
            return false;
          }
        });
        if (!alreadyConnected) {
          try {
            const source = audioCtx.createMediaStreamSource(audioEl.srcObject);
            source.connect(dest);
            sourcesRef.current.push(source);
            console.log("[AudioRecorder] Connected new audio source");
          } catch {
            // Ignore
          }
        }
      }
    });
  }, []);

  /**
   * Stop recording and finalize the audio blob.
   */
  const stopRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
      recorderRef.current = null;
    }

    // Clean up audio context
    sourcesRef.current.forEach((s) => {
      try { s.disconnect(); } catch { /* ignore */ }
    });
    sourcesRef.current = [];

    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    destRef.current = null;

    console.log("[AudioRecorder] Stopped recording");
  }, []);

  return { startRecording, stopRecording, refreshSources };
}

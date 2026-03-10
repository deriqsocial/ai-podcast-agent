import { useCallback, useEffect } from "react";
import { useRoomContext } from "@livekit/components-react";
import { RoomEvent } from "livekit-client";
import type { RemoteParticipant, DataPacket_Kind } from "livekit-client";
import { encode, decode } from "../lib/dataMessages";
import { TOPICS } from "../types";
import type {
  TranscriptEntry,
  UsagePayload,
  AgentStatusPayload,
  SegmentPayload,
} from "../types";
import { useStudioStore } from "../stores/studioStore";

/**
 * Hook that wires up LiveKit data-channel messaging.
 *
 * - Sends messages to the agent via `sendMessage(topic, payload)`
 * - Listens for agent → frontend messages and dispatches to stores
 */
export function useDataChannel() {
  const room = useRoomContext();
  const {
    addTranscriptEntry,
    updateTranscriptEntry,
    setUsage,
    setAgentState,
    setAgentReady,
    setActiveSegmentId,
  } = useStudioStore();

  // ── Send a message to the agent ──────────────────────────────
  const sendMessage = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (topic: string, payload: any) => {
      const data = encode(payload);
      room.localParticipant.publishData(data, {
        reliable: true,
        topic,
      });
    },
    [room]
  );

  // ── Listen for agent messages ────────────────────────────────
  useEffect(() => {
    const handleData = (
      payload: Uint8Array,
      _participant?: RemoteParticipant,
      _kind?: DataPacket_Kind,
      topic?: string
    ) => {
      if (!topic) return;

      switch (topic) {
        case TOPICS.TRANSCRIPT: {
          const entry = decode<TranscriptEntry>(payload);
          // If we already have this ID, update it (e.g. interim → final)
          if (entry.isFinal) {
            updateTranscriptEntry(entry.id, entry);
          }
          addTranscriptEntry(entry);
          break;
        }
        case TOPICS.USAGE: {
          const usage = decode<UsagePayload>(payload);
          setUsage(usage);
          break;
        }
        case TOPICS.STATUS: {
          const status = decode<AgentStatusPayload>(payload);
          setAgentState(status.state);
          setAgentReady(true); // Agent has communicated — it's in the room
          break;
        }
        case TOPICS.SEGMENT: {
          const seg = decode<SegmentPayload>(payload);
          setActiveSegmentId(seg.activeSegmentId);
          break;
        }
      }
    };

    room.on(RoomEvent.DataReceived, handleData);
    return () => {
      room.off(RoomEvent.DataReceived, handleData);
    };
  }, [room, addTranscriptEntry, updateTranscriptEntry, setUsage, setAgentState, setAgentReady, setActiveSegmentId]);

  return { sendMessage };
}

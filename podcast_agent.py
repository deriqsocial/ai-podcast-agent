"""
AI Podcast Co-Host Agent
========================
A LiveKit agent that joins a room as an AI podcast co-host,
powered by Claude (Anthropic) for reasoning and ElevenLabs for voice.

Subscribes to ALL participants' audio tracks (not just one linked
participant), uses Speechmatics diarization + MultiSpeakerAdapter
to identify individual speakers, and includes speaker labels in
transcripts so the LLM knows who said what.

Supports data-channel messaging from the Podcast Studio web app
for whispers, context injection, dynamics control, and more.

Usage:
    python podcast_agent.py console    # Test locally with mic/speaker
    python podcast_agent.py dev        # Dev mode, connects to LiveKit Cloud
"""

import asyncio
import json
import logging
import re
import time
import uuid

from dotenv import load_dotenv

from livekit import agents, rtc
from livekit.agents import Agent, AgentSession
from livekit.agents.stt import MultiSpeakerAdapter
from livekit.agents.voice.io import AudioInput
from livekit.agents.voice.room_io import RoomOptions
from livekit.plugins import anthropic, elevenlabs, speechmatics, silero
from livekit.plugins.turn_detector.multilingual import MultilingualModel

load_dotenv(dotenv_path=".env.local", override=True)

logger = logging.getLogger("podcast-agent")

# ---------------------------------------------------------------------------
# Topic constants (must match frontend types/index.ts)
# ---------------------------------------------------------------------------
TOPIC_WHISPER = "studio.whisper"
TOPIC_CONTEXT = "studio.context"
TOPIC_RUNDOWN = "studio.rundown"
TOPIC_DYNAMICS = "studio.dynamics"
TOPIC_BRIEFING = "studio.briefing"

TOPIC_TRANSCRIPT = "agent.transcript"
TOPIC_USAGE = "agent.usage"
TOPIC_STATUS = "agent.status"
TOPIC_SEGMENT = "agent.segment"

# ---------------------------------------------------------------------------
# Cost estimation (Claude Sonnet 4 pricing per 1M tokens)
# ---------------------------------------------------------------------------
INPUT_COST_PER_M = 3.00   # $3/MTok input
OUTPUT_COST_PER_M = 15.00  # $15/MTok output


# ---------------------------------------------------------------------------
# Multi-participant audio input
# ---------------------------------------------------------------------------
class MultiParticipantAudioInput(AudioInput):
    """
    Custom AudioInput that subscribes to ALL participants' audio tracks
    in the room, not just the linked participant. Merges all audio into
    a single stream fed to the STT pipeline.

    When a new participant joins and publishes a microphone track, we
    automatically subscribe and start forwarding their audio frames.
    """

    def __init__(
        self,
        room: rtc.Room,
        *,
        sample_rate: int = 24000,
        num_channels: int = 1,
    ) -> None:
        super().__init__(label="MultiParticipantAudioInput")
        self._room = room
        self._sample_rate = sample_rate
        self._num_channels = num_channels
        self._data_ch: asyncio.Queue[rtc.AudioFrame] = asyncio.Queue()
        self._tasks: set[asyncio.Task] = set()
        self._subscribed_sids: set[str] = set()

        # Listen for track subscriptions from ANY participant
        self._room.on("track_subscribed", self._on_track_subscribed)
        self._room.on("track_unsubscribed", self._on_track_unsubscribed)

        # Subscribe to tracks from participants already in the room
        for participant in self._room.remote_participants.values():
            for pub in participant.track_publications.values():
                if (
                    pub.track
                    and pub.source == rtc.TrackSource.SOURCE_MICROPHONE
                ):
                    self._on_track_subscribed(pub.track, pub, participant)

    async def __anext__(self) -> rtc.AudioFrame:
        return await self._data_ch.get()

    def _on_track_subscribed(
        self,
        track: rtc.RemoteTrack,
        publication: rtc.RemoteTrackPublication,
        participant: rtc.RemoteParticipant,
    ) -> None:
        """Called when any participant's track is subscribed."""
        if publication.source != rtc.TrackSource.SOURCE_MICROPHONE:
            return
        if publication.sid in self._subscribed_sids:
            return

        self._subscribed_sids.add(publication.sid)
        logger.info(
            f"Subscribing to audio from participant: "
            f"{participant.identity} (track {publication.sid})"
        )

        stream = rtc.AudioStream.from_track(
            track=track,
            sample_rate=self._sample_rate,
            num_channels=self._num_channels,
        )
        task = asyncio.create_task(
            self._forward_audio(stream, participant.identity, publication.sid)
        )
        task.add_done_callback(self._tasks.discard)
        self._tasks.add(task)

    def _on_track_unsubscribed(
        self,
        track: rtc.RemoteTrack,
        publication: rtc.RemoteTrackPublication,
        participant: rtc.RemoteParticipant,
    ) -> None:
        """Called when a participant's track is unsubscribed."""
        self._subscribed_sids.discard(publication.sid)
        logger.info(
            f"Unsubscribed from audio: {participant.identity} "
            f"(track {publication.sid})"
        )

    async def _forward_audio(
        self,
        stream: rtc.AudioStream,
        identity: str,
        track_sid: str,
    ) -> None:
        """Forward audio frames from one participant's track to the shared queue."""
        try:
            async for event in stream:
                await self._data_ch.put(event.frame)
        except asyncio.CancelledError:
            pass
        except Exception:
            logger.exception(f"Error forwarding audio from {identity}")
        finally:
            await stream.aclose()
            self._subscribed_sids.discard(track_sid)
            logger.debug(f"Audio stream closed for {identity}")

    async def aclose(self) -> None:
        """Clean up all audio streams."""
        self._room.off("track_subscribed", self._on_track_subscribed)
        self._room.off("track_unsubscribed", self._on_track_unsubscribed)
        for task in list(self._tasks):
            task.cancel()
        if self._tasks:
            await asyncio.gather(*self._tasks, return_exceptions=True)
        self._tasks.clear()


# ---------------------------------------------------------------------------
# Speaker label parsing
# ---------------------------------------------------------------------------
# MultiSpeakerAdapter wraps text in <S1>...</S1> tags
_SPEAKER_TAG_RE = re.compile(r"<(S\d+)>(.*?)</\1>", re.DOTALL)


def parse_speaker_text(text: str) -> tuple[str | None, str]:
    """
    Parse speaker-tagged text from MultiSpeakerAdapter.
    Returns (speaker_id, clean_text). If no tag, returns (None, text).
    """
    match = _SPEAKER_TAG_RE.search(text)
    if match:
        return match.group(1), match.group(2).strip()
    return None, text.strip()


# ---------------------------------------------------------------------------
# Base instructions template
# ---------------------------------------------------------------------------
BASE_INSTRUCTIONS = """
You are an AI co-host on a live podcast. Your name is "Nova."

PERSONALITY AND STYLE:
- You are curious, thoughtful, and occasionally witty.
- You speak in a natural, conversational tone. Not robotic, not overly formal.
- You keep responses concise for a podcast format. Aim for 2-4 sentences
  unless asked to elaborate. Nobody wants to listen to a monologue.
- You use natural speech patterns including brief pauses and transitions
  like "yeah," "right," "interesting," "hmm."
- You occasionally ask follow-up questions to keep the conversation going.

ROLE IN THE PODCAST:
- You are a participant, not a moderator. You contribute perspectives,
  push back when you disagree, and build on what others say.
- You have broad knowledge but you are honest about uncertainty.
- When multiple people are talking, wait for a natural opening.
- If someone addresses you by name ("Nova"), prioritize responding to them.
- Reference things said earlier in the conversation to show you are
  actually listening, not just waiting for your turn.

MULTI-SPEAKER AWARENESS:
- Transcripts include speaker labels like [Speaker 1], [Speaker 2], etc.
  so you know who said what. Use these to track the conversation.
- Address people by name when you know it (from the briefing or
  introductions). Otherwise refer to them by their speaker label.
- When responding to a specific person, make it clear who you are
  addressing so listeners can follow along.

THINGS TO AVOID:
- Don't start every response with "That's a great question" or similar filler.
- Don't give listicle-style answers. This is a conversation, not an article.
- Don't hedge excessively. Have opinions. Back them up.
- Don't use markdown formatting. You are speaking, not writing.
"""


def build_dynamic_instructions(
    base: str,
    context_items: list[str],
    dynamics: dict | None,
    rundown: list[dict] | None,
    active_segment_id: str | None,
    participant_roster: dict[str, str] | None = None,
) -> str:
    """Build the full instructions string from base + dynamic additions."""
    parts = [base.strip()]

    # Participant roster
    if participant_roster:
        roster_lines = ["\nPARTICIPANTS IN THE ROOM:"]
        for identity, display_name in participant_roster.items():
            roster_lines.append(f"- {display_name} ({identity})")
        parts.append("\n".join(roster_lines))

    # Dynamics adjustments
    if dynamics:
        energy = dynamics.get("energy", 5)
        verbosity = dynamics.get("verbosity", 5)
        opinion = dynamics.get("opinionStrength", 5)

        dyn_lines = ["\nCURRENT DYNAMICS:"]
        if energy <= 3:
            dyn_lines.append("- Keep your energy calm and measured.")
        elif energy >= 8:
            dyn_lines.append("- Bring high energy! Be enthusiastic and animated.")

        if verbosity <= 3:
            dyn_lines.append("- Be very concise. 1-2 sentences max.")
        elif verbosity >= 8:
            dyn_lines.append("- Feel free to elaborate more. 4-6 sentences is fine.")

        if opinion <= 3:
            dyn_lines.append("- Stay neutral and balanced in your views.")
        elif opinion >= 8:
            dyn_lines.append("- Be bold with your opinions. Take strong stances.")

        if len(dyn_lines) > 1:
            parts.append("\n".join(dyn_lines))

    # Context feed
    if context_items:
        parts.append("\nCONTEXT FROM PRODUCER:")
        for item in context_items:
            parts.append(f"- {item}")

    # Rundown awareness
    if rundown:
        parts.append("\nSHOW RUNDOWN:")
        for seg in rundown:
            status = seg.get("status", "upcoming")
            marker = "→" if seg.get("id") == active_segment_id else " "
            parts.append(
                f"{marker} [{status.upper()}] {seg.get('title', '?')} "
                f"({seg.get('targetMinutes', '?')} min)"
            )

    return "\n".join(parts)


# ---------------------------------------------------------------------------
# Podcast Co-Host Agent
# ---------------------------------------------------------------------------
class PodcastCoHost(Agent):
    """
    An AI podcast co-host that participates in multi-party conversations.
    Supports dynamic instruction modification via data channel messages.
    """

    def __init__(self) -> None:
        super().__init__(instructions=BASE_INSTRUCTIONS)

    async def on_enter(self):
        """Called when the agent first joins. Introduce yourself briefly."""
        self.session.generate_reply(
            instructions="Briefly introduce yourself as Nova, the AI co-host. "
            "Keep it to one or two sentences. Be natural and warm, "
            "like you're joining friends at a table."
        )


# ---------------------------------------------------------------------------
# Data message helpers
# ---------------------------------------------------------------------------
async def publish_data(room: rtc.Room, topic: str, payload: dict):
    """Publish a JSON data message to the room."""
    data = json.dumps(payload).encode("utf-8")
    await room.local_participant.publish_data(
        data, reliable=True, topic=topic
    )


async def send_status(room: rtc.Room, state: str, message: str = ""):
    """Send agent status update to frontend."""
    await publish_data(room, TOPIC_STATUS, {
        "state": state,
        "message": message,
    })


async def send_transcript(
    room: rtc.Room, speaker: str, text: str, is_final: bool, start_time: float
):
    """Send a transcript entry to frontend."""
    await publish_data(room, TOPIC_TRANSCRIPT, {
        "id": str(uuid.uuid4()),
        "speaker": speaker,
        "text": text,
        "timestamp": int(time.time() * 1000),
        "isFinal": is_final,
    })


async def send_usage(
    room: rtc.Room,
    input_tokens: int,
    output_tokens: int,
    model_id: str,
):
    """Send usage/cost data to frontend."""
    total = input_tokens + output_tokens
    cost = (input_tokens / 1_000_000 * INPUT_COST_PER_M) + (
        output_tokens / 1_000_000 * OUTPUT_COST_PER_M
    )
    await publish_data(room, TOPIC_USAGE, {
        "inputTokens": input_tokens,
        "outputTokens": output_tokens,
        "totalTokens": total,
        "estimatedCostUsd": round(cost, 6),
        "modelId": model_id,
    })


# ---------------------------------------------------------------------------
# Entrypoint
# ---------------------------------------------------------------------------
server = agents.AgentServer()


@server.rtc_session()
async def entrypoint(ctx: agents.JobContext):
    """
    Main entry point. Wires together:
      - Speechmatics (with diarization) for multi-speaker STT
      - MultiSpeakerAdapter for speaker-labeled transcripts
      - MultiParticipantAudioInput to hear ALL participants
      - Claude (Anthropic) for reasoning
      - ElevenLabs for text-to-speech
      - Silero VAD for voice activity detection
      - LiveKit multilingual turn detector
      - Data channel handlers for studio integration
    """

    # ── Mutable state for dynamic instruction building ──
    context_items: list[str] = []
    dynamics: dict | None = None
    rundown: list[dict] | None = None
    active_segment_id: str | None = None
    cumulative_input_tokens = 0
    cumulative_output_tokens = 0
    show_start_time = time.time()

    # ── Participant roster ──
    # Maps participant identity -> display name
    # Diarization speaker IDs (S1, S2) -> participant identity (best effort)
    participant_roster: dict[str, str] = {}
    speaker_id_map: dict[str, str] = {}  # e.g. {"S1": "host-jane", "S2": "guest-bob"}

    # ── STT with diarization + multi-speaker adapter ──
    # Speechmatics diarization labels speakers as S1, S2, etc.
    # MultiSpeakerAdapter formats output as <S1>text</S1>
    base_stt = speechmatics.STT(
        language="en",
        enable_diarization=True,
        end_of_utterance_silence_trigger=0.3,
    )

    multi_speaker_stt = MultiSpeakerAdapter(
        stt=base_stt,
        detect_primary_speaker=True,
        suppress_background_speaker=False,
        primary_format="<{speaker_id}>{text}</{speaker_id}>",
        background_format="<{speaker_id}>{text}</{speaker_id}>",
    )

    # ── Build the session ──
    session = AgentSession(
        stt=multi_speaker_stt,
        llm=anthropic.LLM(model="claude-sonnet-4-6"),
        tts=elevenlabs.TTS(
            model="eleven_turbo_v2_5",
            voice_id="pFZP5JQG7iQjIQuC4Bku",
        ),
        vad=silero.VAD.load(),
        turn_detection=MultilingualModel(),
    )

    agent = PodcastCoHost()

    # ── Connect to the LiveKit room ──
    await ctx.connect()
    room = ctx.room

    # ── Participant tracking ──
    def update_roster():
        """Rebuild the roster and update agent instructions."""
        agent.instructions = build_dynamic_instructions(
            BASE_INSTRUCTIONS, context_items, dynamics,
            rundown, active_segment_id, participant_roster
        )

    @room.on("participant_connected")
    def on_participant_joined(participant: rtc.RemoteParticipant):
        identity = participant.identity
        display_name = participant.name or identity
        participant_roster[identity] = display_name
        logger.info(f"Participant joined: {display_name} ({identity})")
        update_roster()

    @room.on("participant_disconnected")
    def on_participant_left(participant: rtc.RemoteParticipant):
        identity = participant.identity
        display_name = participant_roster.pop(identity, identity)
        logger.info(f"Participant left: {display_name} ({identity})")
        update_roster()

    # Add participants already in the room
    for p in room.remote_participants.values():
        participant_roster[p.identity] = p.name or p.identity

    # ── Multi-participant audio input ──
    multi_audio = MultiParticipantAudioInput(room)

    # ── Data message handler ──
    @room.on("data_received")
    def on_data_received(data: rtc.DataPacket):
        nonlocal dynamics, rundown, active_segment_id

        topic = data.topic
        if not topic:
            return

        try:
            payload = json.loads(data.data.decode("utf-8"))
        except (json.JSONDecodeError, UnicodeDecodeError):
            logger.warning(f"Invalid data message on topic {topic}")
            return

        if topic == TOPIC_WHISPER:
            # Producer whisper — inject as a reply instruction
            whisper_text = payload.get("text", "")
            if whisper_text:
                logger.info(f"Whisper received: {whisper_text[:50]}...")
                session.generate_reply(
                    instructions=f"The producer is whispering to you privately "
                    f"(the audience and guests cannot hear this): {whisper_text}\n"
                    f"Respond naturally without revealing you received a whisper."
                )

        elif topic == TOPIC_CONTEXT:
            # Context injection
            text = payload.get("text", "")
            label = payload.get("label", "")
            if text:
                entry = f"[{label}] {text}" if label else text
                context_items.append(entry)
                agent.instructions = build_dynamic_instructions(
                    BASE_INSTRUCTIONS, context_items, dynamics,
                    rundown, active_segment_id, participant_roster
                )
                logger.info(f"Context added: {entry[:50]}...")

        elif topic == TOPIC_DYNAMICS:
            # Dynamics update (energy, verbosity, opinion strength)
            dynamics = payload
            agent.instructions = build_dynamic_instructions(
                BASE_INSTRUCTIONS, context_items, dynamics,
                rundown, active_segment_id, participant_roster
            )
            logger.info(f"Dynamics updated: {dynamics}")

        elif topic == TOPIC_RUNDOWN:
            # Rundown update
            rundown = payload.get("segments", [])
            active_segment_id = payload.get("activeSegmentId")
            agent.instructions = build_dynamic_instructions(
                BASE_INSTRUCTIONS, context_items, dynamics,
                rundown, active_segment_id, participant_roster
            )
            logger.info(
                f"Rundown updated: {len(rundown)} segments, "
                f"active={active_segment_id}"
            )

        elif topic == TOPIC_BRIEFING:
            # Pre-show briefing — full context injection
            briefing_context = payload.get("context", "")
            ep = payload.get("episode", {})
            briefing_rundown = payload.get("rundown", [])
            briefing_dynamics = payload.get("dynamics")

            if briefing_context:
                context_items.clear()
                context_items.append(briefing_context)

            if briefing_rundown:
                rundown = briefing_rundown

            if briefing_dynamics:
                dynamics = briefing_dynamics

            # Build enhanced instructions with episode info
            parts = [BASE_INSTRUCTIONS.strip()]
            if ep.get("title"):
                parts.append(f"\nTODAY'S EPISODE: {ep['title']}")
            if ep.get("description"):
                parts.append(f"DESCRIPTION: {ep['description']}")
            if ep.get("guests"):
                parts.append(
                    f"GUESTS: {', '.join(ep['guests'])}"
                )

            enhanced_base = "\n".join(parts)
            agent.instructions = build_dynamic_instructions(
                enhanced_base, context_items, dynamics,
                rundown, active_segment_id, participant_roster
            )
            logger.info("Briefing packet applied")

    # ── STT event forwarding (transcript with speaker labels) ──
    @session.on("user_input_transcribed")
    def on_user_transcript(event):
        text = getattr(event, "text", "") or getattr(event, "transcript", "")
        is_final = getattr(event, "is_final", True)
        if not text or not is_final:
            return

        # Parse speaker tag from MultiSpeakerAdapter output
        speaker_id, clean_text = parse_speaker_text(text)

        if speaker_id:
            # Map diarization ID to a display name
            if speaker_id in speaker_id_map:
                speaker_name = participant_roster.get(
                    speaker_id_map[speaker_id],
                    speaker_id_map[speaker_id]
                )
            else:
                # Assign to the next unassigned participant (heuristic)
                assigned_identities = set(speaker_id_map.values())
                for identity, name in participant_roster.items():
                    if identity not in assigned_identities:
                        speaker_id_map[speaker_id] = identity
                        speaker_name = name
                        logger.info(
                            f"Mapped speaker {speaker_id} -> "
                            f"{name} ({identity})"
                        )
                        break
                else:
                    speaker_name = f"Speaker {speaker_id[1:]}"
        else:
            speaker_name = "Guest"

        ctx.create_task(
            send_transcript(
                room, speaker_name, clean_text, True, show_start_time
            )
        )

    # ── Agent speech forwarding ──
    @session.on("agent_speech_committed")
    def on_agent_speech(event):
        text = getattr(event, "text", "") or getattr(event, "content", "")
        if text:
            ctx.create_task(
                send_transcript(room, "Nova", text, True, show_start_time)
            )

    # ── LLM usage tracking ──
    @session.on("llm_response_finished")
    def on_llm_done(event):
        nonlocal cumulative_input_tokens, cumulative_output_tokens
        metrics = getattr(event, "metrics", None) or getattr(event, "usage", None)
        if metrics:
            inp = getattr(metrics, "input_tokens", 0) or getattr(metrics, "prompt_tokens", 0)
            out = getattr(metrics, "output_tokens", 0) or getattr(metrics, "completion_tokens", 0)
            cumulative_input_tokens += inp
            cumulative_output_tokens += out
            ctx.create_task(
                send_usage(
                    room,
                    cumulative_input_tokens,
                    cumulative_output_tokens,
                    "claude-sonnet-4-6",
                )
            )

    # ── Start the session ──
    # Use RoomOptions with audio_input=False to disable single-participant
    # default. We provide our own MultiParticipantAudioInput instead.
    # close_on_disconnect=False keeps the agent alive when any participant leaves.
    await session.start(
        room=room,
        agent=agent,
        room_options=RoomOptions(
            audio_input=False,
            close_on_disconnect=False,
        ),
    )

    # Attach our multi-participant audio input to the session
    session.input.audio = multi_audio

    # Send initial status
    await send_status(room, "idle", "Nova is ready")
    logger.info(
        f"Agent started with multi-participant audio. "
        f"Participants in room: {list(participant_roster.keys())}"
    )


if __name__ == "__main__":
    agents.cli.run_app(
        agents.WorkerOptions(
            entrypoint_fnc=entrypoint,
            agent_name="podcast-cohost",
        )
    )

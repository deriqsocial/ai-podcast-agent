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
TOPIC_CONTROL = "studio.control"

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
# Safe-task helper — wraps async tasks so exceptions are logged, not lost
# ---------------------------------------------------------------------------
def _safe_task(coro, *, name: str = "unnamed"):
    """Create an asyncio task with error logging.

    Every fire-and-forget coroutine should go through this so that
    failures surface in the logs instead of vanishing silently.
    """
    async def _wrapper():
        try:
            return await coro
        except Exception:
            logger.exception(f"[TASK FAILED] {name}")
    return asyncio.create_task(_wrapper())


# ---------------------------------------------------------------------------
# Entrypoint
# ---------------------------------------------------------------------------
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

    logger.info("=" * 60)
    logger.info("[BOOT] Entrypoint called — wiring up pipeline")
    logger.info("=" * 60)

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

    # ── Speaker ID remapping ──
    # Speechmatics assigns persistent IDs (S7, S12, etc.) across sessions.
    # We remap them sequentially (S1, S2, ...) for cleaner display.
    speaker_remap: dict[str, str] = {}
    next_speaker_num = 1

    # ── Show paused flag ──
    show_paused = False

    # ── STT with diarization + multi-speaker adapter ──
    logger.info("[BOOT] Creating Speechmatics STT with diarization")
    base_stt = speechmatics.STT(
        language="en",
        enable_diarization=True,
        end_of_utterance_silence_trigger=0.6,
    )

    multi_speaker_stt = MultiSpeakerAdapter(
        stt=base_stt,
        detect_primary_speaker=True,
        suppress_background_speaker=False,
        primary_format="<{speaker_id}>{text}</{speaker_id}>",
        background_format="<{speaker_id}>{text}</{speaker_id}>",
    )

    # ── Build the session ──
    logger.info("[BOOT] Building AgentSession (LLM + TTS + VAD + turn detector)")
    DEFAULT_MODEL = "claude-sonnet-4-6"
    ALLOWED_MODELS = {
        "claude-sonnet-4-6",
        "claude-sonnet-4-5-20250514",
        "claude-haiku-4-5-20251001",
        "claude-opus-4-6",
    }
    current_model_id = DEFAULT_MODEL

    session = AgentSession(
        stt=multi_speaker_stt,
        llm=anthropic.LLM(model=DEFAULT_MODEL),
        tts=elevenlabs.TTS(
            model="eleven_turbo_v2_5",
            voice_id="pFZP5JQG7iQjIQuC4Bku",
        ),
        vad=silero.VAD.load(),
        turn_detection=MultilingualModel(),
    )

    agent = PodcastCoHost()
    logger.info(f"[BOOT] Session: model={DEFAULT_MODEL}, voice=pFZP5JQG7iQjIQuC4Bku, tts=eleven_turbo_v2_5")

    # ── Connect to the LiveKit room ──
    logger.info("[BOOT] Connecting to LiveKit room...")
    await ctx.connect()
    room = ctx.room
    logger.info(f"[BOOT] Connected to room: {room.name}")

    # Tracks the effective base instructions (upgraded after briefing to include episode info)
    current_base = BASE_INSTRUCTIONS

    # ── Participant tracking ──
    def update_roster():
        """Rebuild the roster and update agent instructions."""
        logger.info(f"[ROSTER] Updating instructions — roster: {list(participant_roster.keys())}")
        _safe_task(agent.update_instructions(
            build_dynamic_instructions(
                current_base, context_items, dynamics,
                rundown, active_segment_id, participant_roster
            )
        ), name="update_roster")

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
        nonlocal dynamics, rundown, active_segment_id, current_base, current_model_id, show_paused

        topic = data.topic
        if not topic:
            return

        try:
            payload = json.loads(data.data.decode("utf-8"))
        except (json.JSONDecodeError, UnicodeDecodeError):
            logger.warning(f"[DATA] Invalid JSON on topic {topic}")
            return

        logger.info(f"[DATA] Received topic={topic}")

        if topic == TOPIC_WHISPER:
            whisper_text = payload.get("text", "")
            if whisper_text:
                logger.info(f"[DATA:WHISPER] text={whisper_text[:80]}...")
                session.generate_reply(
                    instructions=f"The producer is whispering to you privately "
                    f"(the audience and guests cannot hear this): {whisper_text}\n"
                    f"Respond naturally without revealing you received a whisper."
                )
                logger.info("[DATA:WHISPER] generate_reply() dispatched")

        elif topic == TOPIC_CONTEXT:
            text = payload.get("text", "")
            label = payload.get("label", "")
            if text:
                entry = f"[{label}] {text}" if label else text
                context_items.append(entry)
                _safe_task(agent.update_instructions(
                    build_dynamic_instructions(
                        current_base, context_items, dynamics,
                        rundown, active_segment_id, participant_roster
                    )
                ), name="context_update_instructions")
                logger.info(f"[DATA:CONTEXT] added: {entry[:80]}...")

        elif topic == TOPIC_DYNAMICS:
            dynamics = payload
            _safe_task(agent.update_instructions(
                build_dynamic_instructions(
                    current_base, context_items, dynamics,
                    rundown, active_segment_id, participant_roster
                )
            ), name="dynamics_update_instructions")
            logger.info(f"[DATA:DYNAMICS] energy={dynamics.get('energy')}, verbosity={dynamics.get('verbosity')}, opinion={dynamics.get('opinionStrength')}")

        elif topic == TOPIC_RUNDOWN:
            rundown = payload.get("segments", [])
            active_segment_id = payload.get("activeSegmentId")
            _safe_task(agent.update_instructions(
                build_dynamic_instructions(
                    current_base, context_items, dynamics,
                    rundown, active_segment_id, participant_roster
                )
            ), name="rundown_update_instructions")
            logger.info(f"[DATA:RUNDOWN] {len(rundown)} segments, active={active_segment_id}")

        elif topic == TOPIC_BRIEFING:
            briefing_context = payload.get("context", "")
            ep = payload.get("episode", {})
            briefing_rundown = payload.get("rundown", [])
            briefing_dynamics = payload.get("dynamics")
            requested_model = payload.get("modelId", "")
            logger.info(f"[DATA:BRIEFING] episode={ep.get('title', '?')}, model={requested_model or 'default'}")

            if briefing_context:
                context_items.clear()
                context_items.append(briefing_context)
                logger.info(f"[DATA:BRIEFING] context loaded ({len(briefing_context)} chars)")

            if briefing_rundown:
                rundown = briefing_rundown
                logger.info(f"[DATA:BRIEFING] rundown loaded ({len(briefing_rundown)} segments)")

            if briefing_dynamics:
                dynamics = briefing_dynamics
                logger.info(f"[DATA:BRIEFING] dynamics loaded")

            # Swap LLM model if requested and allowed
            if requested_model and requested_model in ALLOWED_MODELS:
                if requested_model != current_model_id:
                    session.llm = anthropic.LLM(model=requested_model)
                    current_model_id = requested_model
                    logger.info(f"[DATA:BRIEFING] LLM model switched → {current_model_id}")
            elif requested_model:
                logger.warning(f"[DATA:BRIEFING] Model '{requested_model}' not in whitelist, keeping {current_model_id}")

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

            current_base = "\n".join(parts)
            _safe_task(agent.update_instructions(
                build_dynamic_instructions(
                    current_base, context_items, dynamics,
                    rundown, active_segment_id, participant_roster
                )
            ), name="briefing_update_instructions")
            logger.info("[DATA:BRIEFING] ✓ Briefing packet applied")

        elif topic == TOPIC_CONTROL:
            action = payload.get("action")
            if action == "pause":
                show_paused = True
                session.input.audio = None  # Detach audio → agent stops listening
                logger.info("[CONTROL] Show PAUSED — audio detached")
            elif action == "resume":
                show_paused = False
                session.input.audio = multi_audio  # Re-attach audio
                logger.info("[CONTROL] Show RESUMED — audio re-attached")
            elif action == "stop":
                show_paused = True
                session.input.audio = None
                logger.info("[CONTROL] Show ENDED — audio detached, waiting for disconnect")

    # ── STT event forwarding (transcript with speaker labels) ──
    @session.on("user_input_transcribed")
    def on_user_transcript(event):
        nonlocal next_speaker_num
        text = getattr(event, "text", "") or getattr(event, "transcript", "")
        is_final = getattr(event, "is_final", True)
        if not text or not is_final:
            return

        logger.debug(f"[STT] Raw transcript: {text[:120]}")

        # Parse speaker tag from MultiSpeakerAdapter output
        raw_speaker_id, clean_text = parse_speaker_text(text)

        # Skip very short fragments (likely noise or echo)
        if len(clean_text) < 2:
            logger.debug(f"[STT] Skipping short fragment: '{clean_text}'")
            return

        # Remap speaker IDs sequentially (S7 → S1, S12 → S2, etc.)
        speaker_id = None
        if raw_speaker_id:
            if raw_speaker_id not in speaker_remap:
                remapped = f"S{next_speaker_num}"
                speaker_remap[raw_speaker_id] = remapped
                next_speaker_num += 1
                logger.info(f"[STT] Remapped {raw_speaker_id} → {remapped}")
            speaker_id = speaker_remap[raw_speaker_id]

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
                            f"[STT] Mapped speaker {speaker_id} -> "
                            f"{name} ({identity})"
                        )
                        break
                else:
                    speaker_name = f"Speaker {speaker_id[1:]}"
        else:
            speaker_name = "Guest"

        logger.info(f"[STT] {speaker_name}: {clean_text[:80]}")
        _safe_task(
            send_transcript(
                room, speaker_name, clean_text, True, show_start_time
            ),
            name="send_user_transcript",
        )

    # ── Agent speech forwarding ──
    @session.on("agent_speech_committed")
    def on_agent_speech(event):
        text = getattr(event, "text", "") or getattr(event, "content", "")
        if text:
            logger.info(f"[SPEECH] Nova said: {text[:80]}")
            _safe_task(
                send_transcript(room, "Nova", text, True, show_start_time),
                name="send_agent_transcript",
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
            logger.info(f"[LLM] Usage: +{inp} in / +{out} out (cumulative: {cumulative_input_tokens} in / {cumulative_output_tokens} out)")
            _safe_task(
                send_usage(
                    room,
                    cumulative_input_tokens,
                    cumulative_output_tokens,
                    current_model_id,
                ),
                name="send_usage",
            )
        else:
            logger.debug("[LLM] Response finished but no usage metrics found")

    # ── Pipeline event handlers (visibility into speaking / errors) ──
    @session.on("agent_started_speaking")
    def on_speaking_start(event):
        logger.info("[PIPELINE] Agent started speaking")

    @session.on("agent_stopped_speaking")
    def on_speaking_stop(event):
        logger.info("[PIPELINE] Agent stopped speaking")

    @session.on("agent_speech_interrupted")
    def on_speech_interrupted(event):
        logger.warning("[PIPELINE] Agent speech interrupted by user")

    @session.on("generation_failed")
    def on_generation_failed(event):
        error = getattr(event, "error", None) or getattr(event, "message", "unknown")
        logger.error(f"[PIPELINE] Generation FAILED: {error}")

    @session.on("close")
    def on_session_close(event=None):
        logger.info("[PIPELINE] Session closed")

    # ── Start the session ──
    # Use RoomOptions with audio_input=False to disable single-participant
    # default. We provide our own MultiParticipantAudioInput instead.
    # close_on_disconnect=False keeps the agent alive when any participant leaves.
    logger.info("[BOOT] Starting session...")
    try:
        await session.start(
            room=room,
            agent=agent,
            room_options=RoomOptions(
                audio_input=False,
                close_on_disconnect=False,
            ),
        )
        logger.info("[BOOT] ✓ session.start() completed")
    except Exception:
        logger.exception("[BOOT] ✗ session.start() FAILED")
        raise

    # Attach our multi-participant audio input to the session
    session.input.audio = multi_audio
    logger.info("[BOOT] ✓ Multi-participant audio input attached")

    # Send initial status
    await send_status(room, "idle", "Nova is ready")
    logger.info(
        f"[BOOT] ✓ Agent fully started. "
        f"Participants in room: {list(participant_roster.keys())}"
    )
    logger.info("=" * 60)
    logger.info("[BOOT] Pipeline ready — listening for audio + data messages")
    logger.info("=" * 60)


if __name__ == "__main__":
    agents.cli.run_app(
        agents.WorkerOptions(
            entrypoint_fnc=entrypoint,
        )
    )

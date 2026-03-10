# AI Podcast Co-Host

A real-time AI podcast co-host that joins conversations as a participant alongside human speakers. Built with LiveKit Agents, powered by Claude (Anthropic) for reasoning and ElevenLabs for natural voice output.

## How It Works

The agent joins a LiveKit room as a full participant — just like a human caller. It listens to all speakers, understands who's talking, and contributes to the conversation through a natural-sounding ElevenLabs voice.

**The pipeline:**

```
Human speaks → Deepgram transcribes → Claude thinks → ElevenLabs voices → Everyone hears
```

Typical round-trip latency: 400ms to 900ms (similar to a satellite phone delay).

## Prerequisites

You'll need accounts and API keys from four services:

| Service | What it does | Free tier? | Sign up |
|---------|-------------|------------|---------|
| LiveKit Cloud | Room infrastructure, WebRTC | Yes (generous) | https://cloud.livekit.io |
| Anthropic | Claude LLM (the brain) | Credit-based | https://console.anthropic.com |
| ElevenLabs | Voice synthesis (TTS) | Yes (limited) | https://elevenlabs.io |
| Deepgram | Speech-to-text | Yes ($200 credit) | https://console.deepgram.com |

## Quick Start

### 1. Clone and install

```bash
git clone <your-repo-url>
cd ai-podcast-agent

python -m venv venv
source venv/bin/activate        # macOS/Linux
# venv\Scripts\activate         # Windows

pip install -r requirements.txt
```

### 2. Configure environment

```bash
cp .env.example .env.local
```

Open `.env.local` and fill in your API keys from each service.

### 3. Download required models

First run only — downloads the Silero VAD and turn detection models:

```bash
python podcast_agent.py download-files
```

### 4. Test locally (console mode)

Talk to the agent using your computer's mic and speakers:

```bash
python podcast_agent.py console
```

This runs everything locally. No LiveKit server needed. Good for testing the agent's personality and response quality.

### 5. Run in dev mode (with LiveKit room)

This connects to your LiveKit Cloud project so multiple people can join:

```bash
python podcast_agent.py dev
```

Then open the LiveKit Agents Playground to talk to it in a browser:
https://agents-playground.livekit.io

Or connect from any LiveKit client SDK (web, iOS, Android, Flutter, React Native).

## Customizing Your Co-Host

### Change the personality

Edit the `instructions` string in the `PodcastCoHost` class in `podcast_agent.py`. The prompt shapes everything about how the agent behaves — its name, tone, expertise areas, and conversational style.

### Change the voice

Browse voices at https://elevenlabs.io/voice-library and copy the voice ID. Then update the `voice_id` parameter in the `tts=elevenlabs.TTS(...)` call.

Some good podcast voices to try:
- `pFZP5JQG7iQjIQuC4Bku` — "Lily" (warm, conversational female)
- `TX3LPaxmHKxFdv7VOQHJ` — "Liam" (friendly male)
- `bIHbv24MWmeRgasZH58o` — "Will" (neutral male, the default)
- `EXAVITQu4vr4xnSDxMaL` — "Sarah" (soft, storytelling style)

### Change the LLM

Swap `claude-sonnet-4-20250514` for a different model:
- `claude-haiku-4-5-20251001` — Faster responses, less reasoning depth
- `claude-opus-4-20250514` — Deeper reasoning, slower

### Add multiple AI participants

You can run multiple instances of the agent with different personalities, voices, and names. Each one joins the room as a separate participant. Create a second agent class with different instructions and voice, and start a second `AgentSession`.

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                   LiveKit Room                       │
│                                                      │
│   ┌──────────┐  ┌──────────┐  ┌──────────────────┐  │
│   │  Human   │  │  Human   │  │   AI Co-Host     │  │
│   │  Host    │  │  Guest   │  │   (Nova)         │  │
│   │          │  │          │  │                   │  │
│   │  WebRTC  │  │  WebRTC  │  │  LiveKit Agent   │  │
│   │  Client  │  │  Client  │  │  (Python)        │  │
│   └──────────┘  └──────────┘  └────────┬─────────┘  │
│                                        │             │
└────────────────────────────────────────┼─────────────┘
                                         │
                              ┌──────────┴──────────┐
                              │   Agent Pipeline    │
                              │                     │
                              │  Deepgram STT       │
                              │       ↓             │
                              │  Claude (Anthropic) │
                              │       ↓             │
                              │  ElevenLabs TTS     │
                              │                     │
                              └─────────────────────┘
```

## Recording the Podcast

LiveKit supports server-side recording via Egress. You can record:
- Individual audio tracks (one per participant, ideal for post-production)
- Composite audio (all participants mixed)

See: https://docs.livekit.io/home/egress/overview/

For easier editing workflow, you can also run a parallel recording through Riverside.fm or Zencastr for the human participants and sync the AI audio in post.

## Next Steps

- **Speaker diarization**: Add Speechmatics STT for real-time speaker identification so the AI knows exactly who said what. See the `speaker_id_multi_speaker.py` example in the LiveKit agents repo.
- **Tool use**: Give the agent tools (web search, database lookups) so it can pull in real-time facts during the conversation.
- **Multiple AI agents**: Run two or more agents with different personalities for an AI panel discussion.
- **Phone call-in**: Use LiveKit's SIP/Twilio integration so listeners can call in and talk to the AI live.

# AI Podcast Co-Host — Project Context

## Overview

This is a LiveKit Agents project that creates an AI podcast co-host. The agent joins a LiveKit room as a real-time participant alongside human speakers.

## Tech Stack

- **Framework**: LiveKit Agents SDK (Python, v1.4+)
- **LLM**: Anthropic Claude via `livekit-plugins-anthropic`
- **TTS**: ElevenLabs via `livekit-plugins-elevenlabs` (model: `eleven_turbo_v2_5`)
- **STT**: Deepgram via `livekit-plugins-deepgram` (model: `nova-3`)
- **VAD**: Silero via `livekit-plugins-silero`
- **Turn Detection**: LiveKit multilingual turn detector

## Key Files

- `podcast_agent.py` — Main agent. Contains the `PodcastCoHost` agent class and the `entrypoint` function that wires together STT, LLM, TTS.
- `.env.local` — API keys (not committed). Copy from `.env.example`.
- `requirements.txt` — Python dependencies.

## Running

```bash
python podcast_agent.py console     # Local test with mic/speaker
python podcast_agent.py dev         # Dev mode, connects to LiveKit Cloud
python podcast_agent.py download-files  # First run: download VAD/turn-detection models
```

## Architecture Decisions

- Using `eleven_turbo_v2_5` instead of `eleven_v3` because v3 does not yet support WebSocket streaming in LiveKit, which breaks real-time latency.
- Using Deepgram `nova-3` for STT because it handles overlapping speech better than alternatives and has low latency.
- Claude Sonnet 4 balances speed and intelligence for real-time conversation. Haiku is faster but shallower. Opus is smarter but slower.
- The agent prompt is tuned for podcast-style conversation: concise responses, natural speech patterns, willingness to push back and have opinions.

## Common Modifications

- **Change personality**: Edit the `instructions` string in `PodcastCoHost.__init__`
- **Change voice**: Update `voice_id` in the `elevenlabs.TTS()` call
- **Change LLM**: Swap the `model` string in `anthropic.LLM()`
- **Add tools**: Use the `@function_tool` decorator from `livekit.agents`
- **Add speaker ID**: Replace Deepgram STT with Speechmatics STT which supports real-time diarization

## Relevant Docs

- LiveKit Agents: https://docs.livekit.io/agents/
- Anthropic plugin: https://docs.livekit.io/agents/models/llm/plugins/anthropic/
- ElevenLabs plugin: https://docs.livekit.io/agents/models/tts/plugins/elevenlabs/
- Deepgram plugin: https://docs.livekit.io/agents/models/stt/plugins/deepgram/
- Multi-speaker example: https://github.com/livekit/agents/blob/main/examples/voice_agents/speaker_id_multi_speaker.py

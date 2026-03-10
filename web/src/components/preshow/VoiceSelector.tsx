import { useShowStore } from "../../stores/showStore";
import { VOICE_OPTIONS } from "../../types";

export function VoiceSelector() {
  const voiceId = useShowStore((s) => s.voiceId);
  const setVoiceId = useShowStore((s) => s.setVoiceId);

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold text-surface-300">
        Nova's Voice
      </h3>
      <p className="text-xs text-surface-500">
        Choose a voice for Nova. This is the ElevenLabs voice used for
        text-to-speech.
      </p>

      <div className="space-y-2">
        {VOICE_OPTIONS.map((voice) => (
          <button
            key={voice.id}
            onClick={() => setVoiceId(voice.id)}
            className={`
              w-full flex items-center gap-3 px-4 py-3 rounded-lg border transition-all text-left
              ${
                voiceId === voice.id
                  ? "bg-accent-dim/30 border-accent/40"
                  : "bg-surface-800 border-surface-700 hover:border-surface-600"
              }
            `}
          >
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold
              ${
                voiceId === voice.id
                  ? "bg-accent text-white"
                  : "bg-surface-700 text-surface-400"
              }`}
            >
              {voice.name.charAt(0)}
            </div>
            <div>
              <p
                className={`text-sm font-medium ${
                  voiceId === voice.id ? "text-accent" : "text-surface-300"
                }`}
              >
                {voice.name}
              </p>
              <p className="text-[10px] text-surface-500">
                {voice.description}
              </p>
            </div>
            {voiceId === voice.id && (
              <span className="ml-auto text-accent text-sm">✓</span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

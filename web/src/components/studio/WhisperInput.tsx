import { useState, type FormEvent } from "react";
import { useStudioStore } from "../../stores/studioStore";
import { TOPICS, type WhisperPayload } from "../../types";

interface Props {
  sendMessage: (topic: string, payload: WhisperPayload) => void;
}

export function WhisperInput({ sendMessage }: Props) {
  const [text, setText] = useState("");
  const whisperHistory = useStudioStore((s) => s.whisperHistory);
  const addWhisper = useStudioStore((s) => s.addWhisper);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;

    sendMessage(TOPICS.WHISPER, { text: trimmed, timestamp: Date.now() });
    addWhisper(trimmed);
    setText("");
  };

  return (
    <div className="flex flex-col h-full">
      <p className="text-[10px] text-surface-500 mb-3">
        Send private instructions to Nova. She will respond naturally without
        revealing your whisper.
      </p>

      {/* Whisper input */}
      <form onSubmit={handleSubmit} className="flex gap-2 mb-3">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. Ask about their latest project…"
          className="flex-1 px-3 py-2 rounded-lg bg-surface-800 border border-surface-700 text-sm text-surface-300
                     placeholder:text-surface-600 focus:outline-none focus:border-accent transition-colors"
        />
        <button
          type="submit"
          disabled={!text.trim()}
          className="px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-white text-sm font-medium
                     disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          Whisper
        </button>
      </form>

      {/* History */}
      <div className="flex-1 overflow-y-auto space-y-2">
        {whisperHistory
          .slice()
          .reverse()
          .map((w, i) => (
            <div
              key={i}
              className="px-3 py-2 rounded-lg bg-surface-800/50 border border-surface-800"
            >
              <p className="text-xs text-surface-400">{w.text}</p>
              <p className="text-[10px] text-surface-600 mt-1">
                {new Date(w.timestamp).toLocaleTimeString()}
              </p>
            </div>
          ))}
      </div>
    </div>
  );
}

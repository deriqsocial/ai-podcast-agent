import { useState, type FormEvent } from "react";
import { useStudioStore } from "../../stores/studioStore";
import { TOPICS, type ContextPayload } from "../../types";

interface Props {
  sendMessage: (topic: string, payload: ContextPayload) => void;
}

export function ContextFeed({ sendMessage }: Props) {
  const [text, setText] = useState("");
  const [label, setLabel] = useState("");
  const contextHistory = useStudioStore((s) => s.contextHistory);
  const addContext = useStudioStore((s) => s.addContext);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;

    const payload: ContextPayload = {
      text: trimmed,
      label: label.trim() || undefined,
      timestamp: Date.now(),
    };
    sendMessage(TOPICS.CONTEXT, payload);
    addContext(trimmed, label.trim() || undefined);
    setText("");
    setLabel("");
  };

  return (
    <div className="flex flex-col h-full">
      <p className="text-[10px] text-surface-500 mb-3">
        Push facts, context, or talking points to Nova during the show.
      </p>

      <form onSubmit={handleSubmit} className="space-y-2 mb-3">
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Label (optional): e.g. Fact, Stat, Topic"
          className="w-full px-3 py-1.5 rounded-lg bg-surface-800 border border-surface-700 text-xs text-surface-300
                     placeholder:text-surface-600 focus:outline-none focus:border-accent transition-colors"
        />
        <div className="flex gap-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="e.g. The company was founded in 2019 and has 50 employees…"
            rows={3}
            className="flex-1 px-3 py-2 rounded-lg bg-surface-800 border border-surface-700 text-sm text-surface-300
                       placeholder:text-surface-600 focus:outline-none focus:border-accent transition-colors resize-none"
          />
        </div>
        <button
          type="submit"
          disabled={!text.trim()}
          className="w-full px-4 py-2 rounded-lg bg-info/20 hover:bg-info/30 text-info text-sm font-medium
                     disabled:opacity-40 disabled:cursor-not-allowed transition-colors border border-info/30"
        >
          Push Context
        </button>
      </form>

      {/* History */}
      <div className="flex-1 overflow-y-auto space-y-2">
        {contextHistory
          .slice()
          .reverse()
          .map((c, i) => (
            <div
              key={i}
              className="px-3 py-2 rounded-lg bg-surface-800/50 border border-surface-800"
            >
              {c.label && (
                <span className="text-[10px] font-semibold text-info uppercase tracking-wider">
                  {c.label}
                </span>
              )}
              <p className="text-xs text-surface-400 mt-0.5">{c.text}</p>
              <p className="text-[10px] text-surface-600 mt-1">
                {new Date(c.timestamp).toLocaleTimeString()}
              </p>
            </div>
          ))}
      </div>
    </div>
  );
}

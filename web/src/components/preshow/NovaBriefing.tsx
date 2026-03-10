import { useShowStore } from "../../stores/showStore";

export function NovaBriefing() {
  const briefingContext = useShowStore((s) => s.briefingContext);
  const setBriefingContext = useShowStore((s) => s.setBriefingContext);

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold text-surface-300">
        Brief Nova
      </h3>
      <p className="text-xs text-surface-500">
        Give Nova background context, research notes, or tone guidance.
        This is sent to her when you go live.
      </p>

      <textarea
        value={briefingContext}
        onChange={(e) => setBriefingContext(e.target.value)}
        placeholder={`Example:\n- Today's guest is Dr. Sarah Chen, a marine biologist from UCSD\n- She recently published a paper on coral reef recovery\n- Tone: keep it accessible, avoid too much jargon\n- She prefers to be called Sarah\n- Fun fact: she once swam with whale sharks`}
        rows={10}
        className="w-full px-3 py-2 rounded-lg bg-surface-800 border border-surface-700 text-sm text-surface-300
                   placeholder:text-surface-600 focus:outline-none focus:border-accent transition-colors resize-none leading-relaxed"
      />

      <div className="flex items-center gap-2 text-xs text-surface-500">
        <span className="w-2 h-2 rounded-full bg-accent" />
        {briefingContext.trim()
          ? `${briefingContext.trim().split("\n").length} lines of context ready`
          : "No context added yet"}
      </div>
    </div>
  );
}

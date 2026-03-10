import { useShowStore } from "../../stores/showStore";
import { PreShowSources } from "./PreShowSources";

export function NovaBriefing() {
  const briefingContext = useShowStore((s) => s.briefingContext);
  const setBriefingContext = useShowStore((s) => s.setBriefingContext);
  const sources = useShowStore((s) => s.sources);

  return (
    <div className="space-y-6">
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
          rows={8}
          className="w-full px-3 py-2 rounded-lg bg-surface-800 border border-surface-700 text-sm text-surface-300
                     placeholder:text-surface-600 focus:outline-none focus:border-accent transition-colors resize-none leading-relaxed"
        />

        <div className="flex items-center gap-2 text-xs text-surface-500">
          <span className="w-2 h-2 rounded-full bg-accent" />
          {briefingContext.trim() || sources.length > 0
            ? `${briefingContext.trim() ? `${briefingContext.trim().split("\n").length} lines` : ""}${
                briefingContext.trim() && sources.length > 0 ? " + " : ""
              }${sources.length > 0 ? `${sources.length} source${sources.length > 1 ? "s" : ""}` : ""} ready`
            : "No context added yet"}
        </div>
      </div>

      {/* Divider */}
      <div className="border-t border-surface-800" />

      {/* Source uploader */}
      <PreShowSources />
    </div>
  );
}

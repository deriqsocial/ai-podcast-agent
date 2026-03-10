import { useStudioStore } from "../../stores/studioStore";
import { formatTokens, formatCost } from "../../lib/formatters";

export function UsageMeter() {
  const usage = useStudioStore((s) => s.usage);

  return (
    <div className="space-y-4">
      <p className="text-[10px] text-surface-500">
        Real-time token usage and cost estimates.
      </p>

      {/* Token counts */}
      <div className="grid grid-cols-2 gap-3">
        <div className="px-3 py-2.5 rounded-lg bg-surface-800 border border-surface-700">
          <p className="text-[10px] text-surface-500 uppercase tracking-wider">
            Input
          </p>
          <p className="text-lg font-mono text-surface-300 mt-0.5">
            {formatTokens(usage.inputTokens)}
          </p>
        </div>
        <div className="px-3 py-2.5 rounded-lg bg-surface-800 border border-surface-700">
          <p className="text-[10px] text-surface-500 uppercase tracking-wider">
            Output
          </p>
          <p className="text-lg font-mono text-surface-300 mt-0.5">
            {formatTokens(usage.outputTokens)}
          </p>
        </div>
      </div>

      {/* Total tokens */}
      <div className="px-3 py-2.5 rounded-lg bg-surface-800 border border-surface-700">
        <p className="text-[10px] text-surface-500 uppercase tracking-wider">
          Total Tokens
        </p>
        <p className="text-lg font-mono text-surface-300 mt-0.5">
          {formatTokens(usage.totalTokens)}
        </p>
      </div>

      {/* Cost estimate */}
      <div className="px-3 py-2.5 rounded-lg bg-accent-dim/30 border border-accent/20">
        <p className="text-[10px] text-accent uppercase tracking-wider">
          Estimated Cost
        </p>
        <p className="text-xl font-mono text-accent mt-0.5">
          {formatCost(usage.estimatedCostUsd)}
        </p>
      </div>

      {/* Model info */}
      {usage.modelId && (
        <p className="text-[10px] text-surface-600 text-center">
          Model: {usage.modelId}
        </p>
      )}
    </div>
  );
}

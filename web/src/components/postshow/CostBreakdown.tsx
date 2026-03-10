import { useStudioStore } from "../../stores/studioStore";
import { formatTokens, formatCost } from "../../lib/formatters";

export function CostBreakdown() {
  const usage = useStudioStore((s) => s.usage);

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold text-surface-300">
        Cost Breakdown
      </h3>

      <div className="grid grid-cols-2 gap-3">
        <div className="p-3 rounded-lg bg-surface-800 border border-surface-700">
          <p className="text-[10px] text-surface-500 uppercase tracking-wider">
            Input Tokens
          </p>
          <p className="text-lg font-mono text-surface-300 mt-1">
            {formatTokens(usage.inputTokens)}
          </p>
        </div>
        <div className="p-3 rounded-lg bg-surface-800 border border-surface-700">
          <p className="text-[10px] text-surface-500 uppercase tracking-wider">
            Output Tokens
          </p>
          <p className="text-lg font-mono text-surface-300 mt-1">
            {formatTokens(usage.outputTokens)}
          </p>
        </div>
      </div>

      <div className="p-3 rounded-lg bg-surface-800 border border-surface-700">
        <p className="text-[10px] text-surface-500 uppercase tracking-wider">
          Total Tokens
        </p>
        <p className="text-lg font-mono text-surface-300 mt-1">
          {formatTokens(usage.totalTokens)}
        </p>
      </div>

      <div className="p-4 rounded-lg bg-accent-dim/30 border border-accent/20">
        <p className="text-[10px] text-accent uppercase tracking-wider">
          Total Estimated Cost
        </p>
        <p className="text-2xl font-mono text-accent mt-1">
          {formatCost(usage.estimatedCostUsd)}
        </p>
      </div>

      {usage.modelId && (
        <p className="text-[10px] text-surface-600 text-center">
          Model: {usage.modelId}
        </p>
      )}
    </div>
  );
}

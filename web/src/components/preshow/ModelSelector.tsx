import { useShowStore } from "../../stores/showStore";
import { MODEL_OPTIONS } from "../../types";

export function ModelSelector() {
  const modelId = useShowStore((s) => s.modelId);
  const setModelId = useShowStore((s) => s.setModelId);

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold text-surface-300">
        Nova's Brain
      </h3>
      <p className="text-xs text-surface-500">
        Choose the Claude model powering Nova's responses. Faster models
        reduce latency; more capable models improve reasoning.
      </p>

      <div className="space-y-2">
        {MODEL_OPTIONS.map((model) => (
          <button
            key={model.id}
            onClick={() => setModelId(model.id)}
            className={`
              w-full flex items-center gap-3 px-4 py-3 rounded-lg border transition-all text-left
              ${
                modelId === model.id
                  ? "bg-accent-dim/30 border-accent/40"
                  : "bg-surface-800 border-surface-700 hover:border-surface-600"
              }
            `}
          >
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-bold
              ${
                modelId === model.id
                  ? "bg-accent text-white"
                  : "bg-surface-700 text-surface-400"
              }`}
            >
              {model.name.split(" ").pop()?.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p
                className={`text-sm font-medium ${
                  modelId === model.id ? "text-accent" : "text-surface-300"
                }`}
              >
                {model.name}
              </p>
              <p className="text-[10px] text-surface-500">
                {model.description}
              </p>
            </div>
            {modelId === model.id && (
              <span className="ml-auto text-accent text-sm shrink-0">✓</span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

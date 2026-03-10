import { useShowStore } from "../../stores/showStore";
import { EpisodeSetup } from "./EpisodeSetup";
import { RundownBuilder } from "./RundownBuilder";
import { NovaBriefing } from "./NovaBriefing";
import { VoiceSelector } from "./VoiceSelector";
import { ModelSelector } from "./ModelSelector";

export function PreShowView() {
  const setPhase = useShowStore((s) => s.setPhase);
  const episode = useShowStore((s) => s.episode);

  const handleGoToStudio = () => {
    setPhase("live");
  };

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-4xl mx-auto px-6 py-8 space-y-10">
        {/* Page header */}
        <div>
          <h2 className="text-xl font-bold text-surface-300">
            Pre-Show Setup
          </h2>
          <p className="text-sm text-surface-500 mt-1">
            Configure your episode, build the rundown, and brief Nova before
            going live.
          </p>
        </div>

        {/* Two-column layout for larger screens */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Left column */}
          <div className="space-y-8">
            <section className="p-5 rounded-xl bg-surface-900 border border-surface-800">
              <EpisodeSetup />
            </section>

            <section className="p-5 rounded-xl bg-surface-900 border border-surface-800">
              <VoiceSelector />
            </section>

            <section className="p-5 rounded-xl bg-surface-900 border border-surface-800">
              <ModelSelector />
            </section>
          </div>

          {/* Right column */}
          <div className="space-y-8">
            <section className="p-5 rounded-xl bg-surface-900 border border-surface-800">
              <RundownBuilder />
            </section>

            <section className="p-5 rounded-xl bg-surface-900 border border-surface-800">
              <NovaBriefing />
            </section>
          </div>
        </div>

        {/* Go to Studio button */}
        <div className="flex justify-center pb-8">
          <button
            onClick={handleGoToStudio}
            className="px-8 py-3 rounded-xl bg-accent hover:bg-accent-hover text-white text-base font-semibold
                       transition-colors shadow-lg shadow-accent/20"
          >
            {episode.title ? "Enter Studio →" : "Skip to Studio →"}
          </button>
        </div>
      </div>
    </div>
  );
}

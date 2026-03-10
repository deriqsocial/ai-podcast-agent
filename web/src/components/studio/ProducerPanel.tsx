import { useState } from "react";
import { WhisperInput } from "./WhisperInput";
import { ContextFeed } from "./ContextFeed";
import { SourceUploader } from "./SourceUploader";
import { RundownTracker } from "./RundownTracker";
import { DynamicsPanel } from "./DynamicsPanel";
import { UsageMeter } from "./UsageMeter";

type Tab = "whisper" | "sources" | "context" | "rundown" | "dynamics" | "usage";

const TABS: { key: Tab; label: string }[] = [
  { key: "whisper", label: "Whisper" },
  { key: "sources", label: "Sources" },
  { key: "context", label: "Context" },
  { key: "rundown", label: "Rundown" },
  { key: "dynamics", label: "Dynamics" },
  { key: "usage", label: "Usage" },
];

interface Props {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sendMessage: (topic: string, payload: any) => void;
}

export function ProducerPanel({ sendMessage }: Props) {
  const [activeTab, setActiveTab] = useState<Tab>("whisper");

  return (
    <div className="flex flex-col h-full">
      {/* Tab bar */}
      <div className="flex border-b border-surface-800 px-1 overflow-x-auto">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`
              px-2.5 py-2 text-[11px] font-medium transition-colors border-b-2 whitespace-nowrap
              ${
                activeTab === tab.key
                  ? "text-accent border-accent"
                  : "text-surface-500 border-transparent hover:text-surface-300"
              }
            `}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto p-4">
        {activeTab === "whisper" && <WhisperInput sendMessage={sendMessage} />}
        {activeTab === "sources" && <SourceUploader sendMessage={sendMessage} />}
        {activeTab === "context" && <ContextFeed sendMessage={sendMessage} />}
        {activeTab === "rundown" && (
          <RundownTracker sendMessage={sendMessage} />
        )}
        {activeTab === "dynamics" && (
          <DynamicsPanel sendMessage={sendMessage} />
        )}
        {activeTab === "usage" && <UsageMeter />}
      </div>
    </div>
  );
}

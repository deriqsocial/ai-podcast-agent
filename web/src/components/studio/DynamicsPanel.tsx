import { useShowStore } from "../../stores/showStore";
import { TOPICS, type DynamicsPayload } from "../../types";

interface Props {
  sendMessage: (topic: string, payload: DynamicsPayload) => void;
}

function Slider({
  label,
  value,
  onChange,
  leftLabel,
  rightLabel,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  leftLabel: string;
  rightLabel: string;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-surface-400">{label}</span>
        <span className="text-xs font-mono text-surface-500">{value}/10</span>
      </div>
      <input
        type="range"
        min={1}
        max={10}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 rounded-full appearance-none cursor-pointer
                   bg-surface-700 accent-accent"
      />
      <div className="flex justify-between">
        <span className="text-[10px] text-surface-600">{leftLabel}</span>
        <span className="text-[10px] text-surface-600">{rightLabel}</span>
      </div>
    </div>
  );
}

export function DynamicsPanel({ sendMessage }: Props) {
  const dynamics = useShowStore((s) => s.dynamics);
  const setDynamics = useShowStore((s) => s.setDynamics);

  const handleChange = (key: keyof DynamicsPayload, value: number) => {
    const updated = { ...dynamics, [key]: value };
    setDynamics(updated);
    sendMessage(TOPICS.DYNAMICS, updated);
  };

  return (
    <div className="space-y-5">
      <p className="text-[10px] text-surface-500">
        Adjust Nova's personality in real-time. Changes take effect on her next
        response.
      </p>

      <Slider
        label="Energy"
        value={dynamics.energy}
        onChange={(v) => handleChange("energy", v)}
        leftLabel="Calm"
        rightLabel="High Energy"
      />

      <Slider
        label="Verbosity"
        value={dynamics.verbosity}
        onChange={(v) => handleChange("verbosity", v)}
        leftLabel="Concise"
        rightLabel="Detailed"
      />

      <Slider
        label="Opinion Strength"
        value={dynamics.opinionStrength}
        onChange={(v) => handleChange("opinionStrength", v)}
        leftLabel="Neutral"
        rightLabel="Opinionated"
      />
    </div>
  );
}

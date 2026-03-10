import { useState } from "react";
import { useShowStore } from "../../stores/showStore";
import { nanoid } from "../../lib/formatters";
import type { RundownSegment } from "../../types";

export function RundownBuilder() {
  const rundown = useShowStore((s) => s.rundown);
  const addSegment = useShowStore((s) => s.addSegment);
  const removeSegment = useShowStore((s) => s.removeSegment);
  const setRundown = useShowStore((s) => s.setRundown);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [minutes, setMinutes] = useState(5);

  const handleAdd = () => {
    if (!title.trim()) return;
    const seg: RundownSegment = {
      id: nanoid(),
      title: title.trim(),
      description: description.trim(),
      targetMinutes: minutes,
      status: "upcoming",
    };
    addSegment(seg);
    setTitle("");
    setDescription("");
    setMinutes(5);
  };

  const handleMoveUp = (index: number) => {
    if (index === 0) return;
    const newRundown = [...rundown];
    [newRundown[index - 1], newRundown[index]] = [
      newRundown[index],
      newRundown[index - 1],
    ];
    setRundown(newRundown);
  };

  const handleMoveDown = (index: number) => {
    if (index >= rundown.length - 1) return;
    const newRundown = [...rundown];
    [newRundown[index], newRundown[index + 1]] = [
      newRundown[index + 1],
      newRundown[index],
    ];
    setRundown(newRundown);
  };

  const totalMinutes = rundown.reduce((sum, s) => sum + s.targetMinutes, 0);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-surface-300">
          Show Rundown
        </h3>
        <span className="text-xs text-surface-500">
          Total: {totalMinutes} min
        </span>
      </div>

      {/* Helpful description */}
      <div className="px-3 py-2.5 rounded-lg bg-surface-800/50 border border-surface-800">
        <p className="text-[11px] text-surface-400 leading-relaxed">
          📋 Plan your episode structure — add segments like <strong className="text-surface-300">Intro</strong>,{" "}
          <strong className="text-surface-300">Topic 1</strong>,{" "}
          <strong className="text-surface-300">Q&A</strong>,{" "}
          <strong className="text-surface-300">Outro</strong>{" "}
          with target durations. Nova will be aware of your rundown and can help keep
          the show on track during recording.
        </p>
      </div>

      {/* Segment list */}
      {rundown.length > 0 && (
        <div className="space-y-2">
          {rundown.map((seg, i) => (
            <div
              key={seg.id}
              className="flex items-center gap-3 px-3 py-2.5 rounded-lg bg-surface-800 border border-surface-700 group"
            >
              <span className="text-xs text-surface-600 font-mono w-5 text-center">
                {i + 1}
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-surface-300 font-medium truncate">
                  {seg.title}
                </p>
                {seg.description && (
                  <p className="text-[10px] text-surface-500 truncate">
                    {seg.description}
                  </p>
                )}
              </div>
              <span className="text-xs text-surface-500 shrink-0">
                {seg.targetMinutes}m
              </span>
              <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  onClick={() => handleMoveUp(i)}
                  className="text-[10px] text-surface-500 hover:text-surface-300 px-1"
                >
                  ↑
                </button>
                <button
                  onClick={() => handleMoveDown(i)}
                  className="text-[10px] text-surface-500 hover:text-surface-300 px-1"
                >
                  ↓
                </button>
                <button
                  onClick={() => removeSegment(seg.id)}
                  className="text-[10px] text-surface-500 hover:text-danger px-1"
                >
                  ×
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add segment form */}
      <div className="p-3 rounded-lg bg-surface-900 border border-surface-800 space-y-2">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleAdd())}
          placeholder="Segment title (e.g. Intro, Topic 1, Q&A)"
          className="w-full px-3 py-1.5 rounded-lg bg-surface-800 border border-surface-700 text-sm text-surface-300
                     placeholder:text-surface-600 focus:outline-none focus:border-accent transition-colors"
        />
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Brief description (optional)"
          className="w-full px-3 py-1.5 rounded-lg bg-surface-800 border border-surface-700 text-xs text-surface-300
                     placeholder:text-surface-600 focus:outline-none focus:border-accent transition-colors"
        />
        <div className="flex items-center gap-3">
          <label className="text-xs text-surface-500">Duration:</label>
          <input
            type="number"
            value={minutes}
            onChange={(e) => setMinutes(Math.max(1, Number(e.target.value)))}
            min={1}
            max={120}
            className="w-16 px-2 py-1 rounded bg-surface-800 border border-surface-700 text-sm text-surface-300
                       focus:outline-none focus:border-accent text-center"
          />
          <span className="text-xs text-surface-500">min</span>
          <div className="flex-1" />
          <button
            onClick={handleAdd}
            disabled={!title.trim()}
            className="px-4 py-1.5 rounded-lg bg-accent hover:bg-accent-hover text-white text-sm font-medium
                       disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Add Segment
          </button>
        </div>
      </div>
    </div>
  );
}

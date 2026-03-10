import { useState } from "react";
import { useShowStore } from "../../stores/showStore";

export function EpisodeSetup() {
  const episode = useShowStore((s) => s.episode);
  const setEpisode = useShowStore((s) => s.setEpisode);
  const [guestInput, setGuestInput] = useState("");

  const handleAddGuest = () => {
    const name = guestInput.trim();
    if (name && !episode.guests.includes(name)) {
      setEpisode({ guests: [...episode.guests, name] });
      setGuestInput("");
    }
  };

  const handleRemoveGuest = (name: string) => {
    setEpisode({ guests: episode.guests.filter((g) => g !== name) });
  };

  const [tagInput, setTagInput] = useState("");

  const handleAddTag = () => {
    const tag = tagInput.trim().toLowerCase();
    if (tag && !episode.tags.includes(tag)) {
      setEpisode({ tags: [...episode.tags, tag] });
      setTagInput("");
    }
  };

  const handleRemoveTag = (tag: string) => {
    setEpisode({ tags: episode.tags.filter((t) => t !== tag) });
  };

  return (
    <div className="space-y-5">
      <h3 className="text-sm font-semibold text-surface-300">Episode Details</h3>

      {/* Title */}
      <div>
        <label className="block text-xs text-surface-500 mb-1">
          Episode Title
        </label>
        <input
          type="text"
          value={episode.title}
          onChange={(e) => setEpisode({ title: e.target.value })}
          placeholder="e.g. The Future of AI in Creative Work"
          className="w-full px-3 py-2 rounded-lg bg-surface-800 border border-surface-700 text-sm text-surface-300
                     placeholder:text-surface-600 focus:outline-none focus:border-accent transition-colors"
        />
      </div>

      {/* Description */}
      <div>
        <label className="block text-xs text-surface-500 mb-1">
          Description
        </label>
        <textarea
          value={episode.description}
          onChange={(e) => setEpisode({ description: e.target.value })}
          placeholder="Brief episode description…"
          rows={3}
          className="w-full px-3 py-2 rounded-lg bg-surface-800 border border-surface-700 text-sm text-surface-300
                     placeholder:text-surface-600 focus:outline-none focus:border-accent transition-colors resize-none"
        />
      </div>

      {/* Guests */}
      <div>
        <label className="block text-xs text-surface-500 mb-1">Guests</label>
        <div className="flex gap-2 mb-2">
          <input
            type="text"
            value={guestInput}
            onChange={(e) => setGuestInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleAddGuest())}
            placeholder="Add guest name…"
            className="flex-1 px-3 py-1.5 rounded-lg bg-surface-800 border border-surface-700 text-sm text-surface-300
                       placeholder:text-surface-600 focus:outline-none focus:border-accent transition-colors"
          />
          <button
            onClick={handleAddGuest}
            className="px-3 py-1.5 rounded-lg bg-surface-700 hover:bg-surface-600 text-surface-300 text-sm transition-colors"
          >
            Add
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {episode.guests.map((g) => (
            <span
              key={g}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-800 text-xs text-surface-400"
            >
              {g}
              <button
                onClick={() => handleRemoveGuest(g)}
                className="text-surface-600 hover:text-danger transition-colors"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      </div>

      {/* Tags */}
      <div>
        <label className="block text-xs text-surface-500 mb-1">Tags</label>
        <div className="flex gap-2 mb-2">
          <input
            type="text"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleAddTag())}
            placeholder="Add tag…"
            className="flex-1 px-3 py-1.5 rounded-lg bg-surface-800 border border-surface-700 text-sm text-surface-300
                       placeholder:text-surface-600 focus:outline-none focus:border-accent transition-colors"
          />
          <button
            onClick={handleAddTag}
            className="px-3 py-1.5 rounded-lg bg-surface-700 hover:bg-surface-600 text-surface-300 text-sm transition-colors"
          >
            Add
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {episode.tags.map((t) => (
            <span
              key={t}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-accent-dim/40 text-xs text-accent"
            >
              #{t}
              <button
                onClick={() => handleRemoveTag(t)}
                className="text-accent/50 hover:text-danger transition-colors"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

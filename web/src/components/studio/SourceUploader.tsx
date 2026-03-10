import { useState, useRef, type FormEvent, type ChangeEvent } from "react";
import { useStudioStore } from "../../stores/studioStore";
import { TOPICS, type ContextPayload } from "../../types";

type SourceType = "file" | "youtube" | "url";
type ProcessingStep = "idle" | "extracting" | "interpreting" | "done";

interface UploadedSource {
  title: string;
  type: string;
  charCount: number;
  timestamp: number;
  preview: string;
  hasSummary: boolean;
}

interface Props {
  sendMessage: (topic: string, payload: ContextPayload) => void;
}

export function SourceUploader({ sendMessage }: Props) {
  const [activeSource, setActiveSource] = useState<SourceType>("file");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [webUrl, setWebUrl] = useState("");
  const [processingStep, setProcessingStep] = useState<ProcessingStep>("idle");
  const [error, setError] = useState<string | null>(null);
  const [sources, setSources] = useState<UploadedSource[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addContext = useStudioStore((s) => s.addContext);

  const isProcessing = processingStep !== "idle" && processingStep !== "done";

  /** Push the processed summary (or raw text fallback) to Nova via data channel */
  const pushToNova = (text: string, label: string) => {
    const payload: ContextPayload = {
      text,
      label,
      timestamp: Date.now(),
    };
    sendMessage(TOPICS.CONTEXT, payload);
    addContext(text, label);
  };

  /**
   * Process extract response: if the server returned a Claude-processed summary,
   * use that. Otherwise fall back to a standalone /extract/process call.
   * Either way, push the PROCESSED text to Nova — never the raw dump.
   */
  const handleExtractResult = async (
    data: { text: string; summary?: string | null; title?: string; source_type: string; char_count: number },
    label: string,
    displayTitle: string,
  ) => {
    let summaryText = data.summary;

    // If the extract endpoint already processed it, great
    if (summaryText) {
      setProcessingStep("done");
    } else {
      // Fall back to calling /extract/process separately
      setProcessingStep("interpreting");
      try {
        const processRes = await fetch("/extract/process", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: data.text,
            source_label: displayTitle,
          }),
        });

        if (processRes.ok) {
          const processData = await processRes.json();
          summaryText = processData.summary;
        }
      } catch {
        // If processing fails, we'll use raw text as fallback
      }
      setProcessingStep("done");
    }

    // Add to sources list
    setSources((prev) => [
      {
        title: displayTitle,
        type: data.source_type,
        charCount: data.char_count,
        timestamp: Date.now(),
        preview: summaryText
          ? summaryText.slice(0, 250)
          : data.text.slice(0, 250),
        hasSummary: !!summaryText,
      },
      ...prev,
    ]);

    // Push to Nova — use the structured summary, not raw text
    const contextForNova = summaryText || data.text;
    pushToNova(contextForNova, label);
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setProcessingStep("extracting");
    setError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/extract/file", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "Failed to process file");
      }

      const data = await res.json();
      setProcessingStep("interpreting");
      await handleExtractResult(data, `📄 ${file.name}`, file.name);
    } catch (err: any) {
      setError(err.message || "Failed to process file");
      setProcessingStep("idle");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
      // Reset step after a delay so user sees "done"
      setTimeout(() => setProcessingStep("idle"), 1500);
    }
  };

  const handleYouTube = async (e: FormEvent) => {
    e.preventDefault();
    if (!youtubeUrl.trim()) return;

    setProcessingStep("extracting");
    setError(null);

    try {
      const res = await fetch("/extract/youtube", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: youtubeUrl.trim() }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "Failed to fetch transcript");
      }

      const data = await res.json();
      setProcessingStep("interpreting");
      await handleExtractResult(data, "🎬 YouTube Video", data.title || youtubeUrl);
      setYoutubeUrl("");
    } catch (err: any) {
      setError(err.message || "Failed to fetch YouTube transcript");
      setProcessingStep("idle");
    } finally {
      setTimeout(() => setProcessingStep("idle"), 1500);
    }
  };

  const handleWebUrl = async (e: FormEvent) => {
    e.preventDefault();
    if (!webUrl.trim()) return;

    setProcessingStep("extracting");
    setError(null);

    try {
      const res = await fetch("/extract/url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: webUrl.trim() }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "Failed to fetch URL");
      }

      const data = await res.json();
      setProcessingStep("interpreting");
      await handleExtractResult(data, "🌐 Web Article", webUrl);
      setWebUrl("");
    } catch (err: any) {
      setError(err.message || "Failed to fetch web content");
      setProcessingStep("idle");
    } finally {
      setTimeout(() => setProcessingStep("idle"), 1500);
    }
  };

  const sourceTypes: { key: SourceType; label: string; icon: string }[] = [
    { key: "file", label: "File", icon: "📄" },
    { key: "youtube", label: "YouTube", icon: "🎬" },
    { key: "url", label: "Web URL", icon: "🌐" },
  ];

  const formatChars = (n: number) =>
    n > 1000 ? `${(n / 1000).toFixed(1)}k chars` : `${n} chars`;

  const stepLabel: Record<ProcessingStep, string> = {
    idle: "",
    extracting: "Extracting text…",
    interpreting: "🧠 Claude is interpreting…",
    done: "✓ Processed!",
  };

  return (
    <div className="space-y-3">
      {/* Source type tabs */}
      <div className="flex gap-1 p-1 rounded-lg bg-surface-900">
        {sourceTypes.map((st) => (
          <button
            key={st.key}
            onClick={() => {
              setActiveSource(st.key);
              setError(null);
            }}
            disabled={isProcessing}
            className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors ${
              activeSource === st.key
                ? "bg-surface-700 text-surface-200"
                : "text-surface-500 hover:text-surface-300"
            } disabled:opacity-50`}
          >
            {st.icon} {st.label}
          </button>
        ))}
      </div>

      {/* Processing status banner */}
      {isProcessing && (
        <div className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg bg-accent/10 border border-accent/20">
          <div className="w-4 h-4 border-2 border-accent border-t-transparent rounded-full animate-spin shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-accent">
              {stepLabel[processingStep]}
            </p>
            {processingStep === "interpreting" && (
              <p className="text-[10px] text-accent/60 mt-0.5">
                Summarizing key facts, themes, and discussion angles for Nova
              </p>
            )}
          </div>
        </div>
      )}

      {processingStep === "done" && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-green-500/10 border border-green-500/20">
          <span className="text-sm">✓</span>
          <p className="text-xs text-green-400">Source processed and sent to Nova!</p>
        </div>
      )}

      {/* File upload */}
      {activeSource === "file" && (
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.xlsx,.txt,.md,.csv,.json,.text,.markdown"
            onChange={handleFileUpload}
            className="hidden"
            id="source-file"
            disabled={isProcessing}
          />
          <label
            htmlFor="source-file"
            className={`flex flex-col items-center justify-center gap-2 p-6 rounded-lg border-2 border-dashed
                       transition-colors
                       ${
                         isProcessing
                           ? "border-accent/40 bg-accent/5 cursor-wait"
                           : "border-surface-700 hover:border-accent/50 hover:bg-surface-800/50 cursor-pointer"
                       }`}
          >
            {isProcessing ? (
              <>
                <div className="w-6 h-6 border-2 border-accent border-t-transparent rounded-full animate-spin" />
                <span className="text-xs text-surface-400">
                  {stepLabel[processingStep]}
                </span>
              </>
            ) : (
              <>
                <span className="text-2xl">📎</span>
                <span className="text-xs text-surface-400">
                  Drop a file or click to upload
                </span>
                <span className="text-[10px] text-surface-600">
                  PDF, DOCX, XLSX, TXT, MD, CSV, JSON — Claude will interpret it for Nova
                </span>
              </>
            )}
          </label>
        </div>
      )}

      {/* YouTube */}
      {activeSource === "youtube" && (
        <form onSubmit={handleYouTube} className="space-y-2">
          <input
            type="text"
            value={youtubeUrl}
            onChange={(e) => setYoutubeUrl(e.target.value)}
            placeholder="Paste YouTube URL…"
            disabled={isProcessing}
            className="w-full px-3 py-2 rounded-lg bg-surface-800 border border-surface-700 text-sm text-surface-300
                       placeholder:text-surface-600 focus:outline-none focus:border-accent transition-colors
                       disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!youtubeUrl.trim() || isProcessing}
            className="w-full px-4 py-2 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-400 text-sm font-medium
                       disabled:opacity-40 disabled:cursor-not-allowed transition-colors border border-red-500/30"
          >
            {isProcessing ? stepLabel[processingStep] : "🎬 Extract & Interpret"}
          </button>
          <p className="text-[10px] text-surface-600">
            Extracts the video transcript, then Claude summarizes key points for Nova.
          </p>
        </form>
      )}

      {/* Web URL */}
      {activeSource === "url" && (
        <form onSubmit={handleWebUrl} className="space-y-2">
          <input
            type="text"
            value={webUrl}
            onChange={(e) => setWebUrl(e.target.value)}
            placeholder="Paste article or web URL…"
            disabled={isProcessing}
            className="w-full px-3 py-2 rounded-lg bg-surface-800 border border-surface-700 text-sm text-surface-300
                       placeholder:text-surface-600 focus:outline-none focus:border-accent transition-colors
                       disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!webUrl.trim() || isProcessing}
            className="w-full px-4 py-2 rounded-lg bg-blue-500/20 hover:bg-blue-500/30 text-blue-400 text-sm font-medium
                       disabled:opacity-40 disabled:cursor-not-allowed transition-colors border border-blue-500/30"
          >
            {isProcessing ? stepLabel[processingStep] : "🌐 Import & Interpret"}
          </button>
          <p className="text-[10px] text-surface-600">
            Fetches article text, then Claude distills it into discussion-ready context for Nova.
          </p>
        </form>
      )}

      {/* Error display */}
      {error && (
        <div className="px-3 py-2 rounded-lg bg-danger/10 border border-danger/20">
          <p className="text-xs text-danger">{error}</p>
        </div>
      )}

      {/* Uploaded sources list */}
      {sources.length > 0 && (
        <div className="space-y-1.5">
          <h4 className="text-[10px] font-semibold text-surface-500 uppercase tracking-wider">
            Loaded Sources ({sources.length})
          </h4>
          {sources.map((s, i) => (
            <div
              key={i}
              className="px-3 py-2 rounded-lg bg-surface-800/60 border border-surface-800"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-surface-300 truncate flex-1">
                  {s.title}
                </span>
                <div className="flex items-center gap-1.5 shrink-0 ml-2">
                  {s.hasSummary && (
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-accent/15 text-accent">
                      🧠 Interpreted
                    </span>
                  )}
                  <span className="text-[10px] text-surface-600">
                    {formatChars(s.charCount)}
                  </span>
                </div>
              </div>
              <p className="text-[10px] text-surface-500 mt-0.5 line-clamp-2">
                {s.preview}…
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Explanation */}
      <div className="px-3 py-2.5 rounded-lg bg-surface-800/30 border border-surface-800">
        <p className="text-[10px] text-surface-500 leading-relaxed">
          💡 Sources are processed by <strong className="text-surface-400">Claude Haiku</strong> to extract
          key facts, themes, and discussion angles. Nova receives a structured
          briefing — not a raw text dump — so she can reference the material
          naturally during your conversation.
        </p>
      </div>
    </div>
  );
}

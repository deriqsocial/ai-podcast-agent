import { useRef, useCallback } from "react";

/**
 * Hook that manages auto-scrolling behavior for the transcript panel.
 * Auto-scrolls to bottom when new entries arrive, unless the user
 * has manually scrolled up (scroll lock).
 */
export function useAutoScroll() {
  const containerRef = useRef<HTMLDivElement>(null);
  const isUserScrolled = useRef(false);

  const handleScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    // Consider "at bottom" if within 60px of the end
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    isUserScrolled.current = !atBottom;
  }, []);

  const scrollToBottom = useCallback(() => {
    if (isUserScrolled.current) return;
    const el = containerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, []);

  const forceScrollToBottom = useCallback(() => {
    isUserScrolled.current = false;
    const el = containerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, []);

  return {
    containerRef,
    handleScroll,
    scrollToBottom,
    forceScrollToBottom,
    isUserScrolled,
  };
}

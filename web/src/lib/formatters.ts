/** Format seconds into MM:SS or HH:MM:SS */
export function formatTime(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = Math.floor(totalSeconds % 60);
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  if (h > 0) {
    return `${h}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

/** Format a token count with comma separators */
export function formatTokens(n: number): string {
  return n.toLocaleString("en-US");
}

/** Format USD cost to 4 decimal places */
export function formatCost(usd: number): string {
  return `$${usd.toFixed(4)}`;
}

/** Generate a short random ID */
export function nanoid(length = 8): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let id = "";
  for (let i = 0; i < length; i++) {
    id += chars[Math.floor(Math.random() * chars.length)];
  }
  return id;
}

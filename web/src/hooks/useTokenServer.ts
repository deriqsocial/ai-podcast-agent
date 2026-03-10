import { useState, useCallback } from "react";

interface TokenResponse {
  token: string;
  livekit_url: string;
}

/**
 * Hook to fetch a LiveKit JWT token from the local token server.
 */
export function useTokenServer() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchToken = useCallback(
    async (identity: string, name?: string, room = "podcast-studio") => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ identity, name, room }),
        });
        if (!res.ok) {
          throw new Error(`Token server error: ${res.status}`);
        }
        const data: TokenResponse = await res.json();
        return data;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to fetch token";
        setError(msg);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  return { fetchToken, loading, error };
}

import { useEffect, useState, useCallback } from "react";
import {
  LiveKitRoom,
  RoomAudioRenderer,
} from "@livekit/components-react";
import { useTokenServer } from "../../hooks/useTokenServer";
import { useStudioStore } from "../../stores/studioStore";
import { StudioInner } from "./StudioInner";

export function StudioView() {
  const { fetchToken, loading: tokenLoading, error: tokenError } = useTokenServer();
  const setConnected = useStudioStore((s) => s.setConnected);

  const [token, setToken] = useState<string | null>(null);
  const [livekitUrl, setLivekitUrl] = useState<string>("");

  // Fetch token on mount
  useEffect(() => {
    fetchToken("producer", "Producer")
      .then((res) => {
        setToken(res.token);
        setLivekitUrl(res.livekit_url);
      })
      .catch(() => {
        /* error handled by hook */
      });
  }, [fetchToken]);

  const handleConnected = useCallback(() => {
    setConnected(true);
  }, [setConnected]);

  const handleDisconnected = useCallback(() => {
    setConnected(false);
  }, [setConnected]);

  if (tokenLoading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-surface-500">Connecting to studio…</p>
        </div>
      </div>
    );
  }

  if (tokenError) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center max-w-md px-6">
          <div className="text-3xl mb-3">⚠️</div>
          <p className="text-sm text-danger mb-2">Failed to connect</p>
          <p className="text-xs text-surface-500">{tokenError}</p>
          <p className="text-xs text-surface-600 mt-4">
            Make sure the token server is running on port 8080.
          </p>
        </div>
      </div>
    );
  }

  if (!token || !livekitUrl) {
    return null;
  }

  return (
    <LiveKitRoom
      serverUrl={livekitUrl}
      token={token}
      connect={true}
      audio={true}
      onConnected={handleConnected}
      onDisconnected={handleDisconnected}
      className="flex-1 flex flex-col"
    >
      {/* Renders all audio from other participants */}
      <RoomAudioRenderer />

      {/* Inner component that can use LiveKit hooks */}
      <StudioInner />
    </LiveKitRoom>
  );
}

"use client";

import { useEffect, useState } from "react";
import { getVideoGeneration } from "@/lib/api/client";
import { Spinner } from "@/components/ui/Spinner";

export interface VideoPlayerProps {
  generationId: string;
  initialUrl?: string;
  onStatusChange?: (status: string) => void;
}

const POLL_MS = 3000;

export function VideoPlayer({
  generationId,
  initialUrl,
  onStatusChange,
}: VideoPlayerProps) {
  const [status, setStatus] = useState<string>("PROCESSING");
  const [url, setUrl] = useState<string | undefined>(initialUrl);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialUrl) {
      setStatus("COMPLETED");
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    async function poll() {
      try {
        const res = await getVideoGeneration(generationId);
        if (cancelled) return;
        setStatus(res.status);
        onStatusChange?.(res.status);
        const playUrl = res.videoUrl ?? res.signedUrl;
        if (playUrl) setUrl(playUrl);
        if (res.errorMessage) setError(res.errorMessage);
        if (
          res.status === "COMPLETED" ||
          res.status === "FAILED" ||
          res.status === "REFUNDED"
        ) {
          return;
        }
        timer = setTimeout(poll, POLL_MS);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load video");
        }
      }
    }

    void poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [generationId, initialUrl, onStatusChange]);

  if (error && !url) {
    return (
      <p className="text-sm text-red-600 rounded-2xl border border-red-100 bg-red-50 p-4" role="alert">
        {error}
      </p>
    );
  }

  if (!url) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-border bg-background p-6">
        <Spinner size="sm" label="Preparing video" />
        <p className="text-sm text-foreground-muted">
          Video status: {status.replace(/_/g, " ").toLowerCase()}…
        </p>
      </div>
    );
  }

  return (
    <video
      className="w-full rounded-2xl border border-border bg-black"
      controls
      playsInline
      src={url}
      aria-label="Lesson video"
    >
      <track kind="captions" />
    </video>
  );
}
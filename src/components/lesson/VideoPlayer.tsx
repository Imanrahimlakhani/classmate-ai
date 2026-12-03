"use client";

import { useEffect, useRef, useState } from "react";
import { getVideoGeneration } from "@/lib/api/client";
import { Spinner } from "@/components/ui/Spinner";

export interface VideoPlayerProps {
  generationId: string;
  initialUrl?: string;
  onStatusChange?: (status: string) => void;
}

const POLL_MS = 3000;
const MAX_ERRORS = 8;

export function VideoPlayer({
  generationId,
  initialUrl,
  onStatusChange,
}: VideoPlayerProps) {
  const [status, setStatus] = useState<string>("PROCESSING");
  const [url, setUrl] = useState<string | undefined>(initialUrl);
  const [error, setError] = useState<string | null>(null);
  const errorsRef = useRef(0);

  useEffect(() => {
    if (!generationId && !initialUrl) return;
    if (initialUrl) {
      setStatus("COMPLETED");
      setUrl(initialUrl);
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function poll() {
      try {
        const res = await getVideoGeneration(generationId);
        if (cancelled) return;
        errorsRef.current = 0;
        setError(null);
        setStatus(res.status);
        onStatusChange?.(res.status);
        const playUrl = res.videoUrl ?? res.signedUrl;
        if (playUrl) {
          setUrl(playUrl);
          return;
        }
        if (res.errorMessage) setError(res.errorMessage);
        if (res.status === "FAILED" || res.status === "REFUNDED") {
          return;
        }
        timer = setTimeout(poll, POLL_MS);
      } catch (err) {
        if (cancelled) return;
        errorsRef.current += 1;
        const message =
          err instanceof Error ? err.message : "Could not load video";
        setError(message);
        if (errorsRef.current < MAX_ERRORS) {
          timer = setTimeout(poll, POLL_MS * 2);
        }
      }
    }

    void poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [generationId, initialUrl, onStatusChange]);

  if (url) {
    return (
      <video
        className="w-full rounded-2xl border border-border bg-black"
        controls
        playsInline
        src={url}
        aria-label="Lesson video"
      />
    );
  }

  if (error && errorsRef.current >= MAX_ERRORS) {
    return (
      <p
        className="text-sm text-red-600 rounded-2xl border border-red-100 bg-red-50 p-4"
        role="alert"
      >
        {error}
      </p>
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-background p-6">
      <Spinner size="sm" label="Preparing video" />
      <div>
        <p className="text-sm text-foreground-muted">
          Video status: {status.replace(/_/g, " ").toLowerCase()}…
        </p>
        {error ? (
          <p className="text-xs text-amber-700 mt-1">
            Retrying playback link… {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

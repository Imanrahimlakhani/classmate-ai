"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Spinner } from "@/components/ui/Spinner";

export interface CapturedImage {
  dataUrl: string;
  mimeType: string;
}

export interface CameraCaptureProps {
  open: boolean;
  onClose: () => void;
  onCapture: (image: CapturedImage) => void;
}

export function CameraCapture({ open, onClose, onCapture }: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const startCamera = useCallback(async () => {
    setError(null);
    setStarting(true);
    stopStream();
    setPreview(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }
    } catch {
      setError(
        "Camera access was denied or unavailable. Check permissions and try again, or upload an image instead.",
      );
    } finally {
      setStarting(false);
    }
  }, [stopStream]);

  useEffect(() => {
    if (open) {
      void startCamera();
    } else {
      stopStream();
      setPreview(null);
      setError(null);
    }
    return () => stopStream();
  }, [open, startCamera, stopStream]);

  function captureFrame() {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    setPreview(dataUrl);
    stopStream();
  }

  function retake() {
    setPreview(null);
    void startCamera();
  }

  function submit() {
    if (!preview) return;
    onCapture({ dataUrl: preview, mimeType: "image/jpeg" });
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Capture your question"
      description="Point your camera at the problem or notes."
      size="lg"
    >
      <div className="space-y-4">
        {error ? (
          <p className="text-sm text-red-600" role="alert">
            {error}
          </p>
        ) : null}

        <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-border bg-slate-100">
          {starting ? (
            <div className="absolute inset-0 flex items-center justify-center">
              <Spinner label="Starting camera" />
            </div>
          ) : null}
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={preview}
              alt="Captured preview"
              className="h-full w-full object-contain"
            />
          ) : (
            <video
              ref={videoRef}
              className="h-full w-full object-cover"
              playsInline
              muted
              aria-label="Camera preview"
            />
          )}
        </div>

        <div className="flex flex-wrap gap-2 justify-end">
          {preview ? (
            <>
              <Button type="button" variant="secondary" onClick={retake}>
                <RefreshCw className="h-4 w-4" aria-hidden />
                Retake
              </Button>
              <Button type="button" onClick={submit}>
                Use photo
              </Button>
            </>
          ) : (
            <>
              {!error ? (
                <Button
                  type="button"
                  onClick={captureFrame}
                  disabled={starting || !!error}
                >
                  <Camera className="h-4 w-4" aria-hidden />
                  Capture
                </Button>
              ) : (
                <Button type="button" variant="secondary" onClick={startCamera}>
                  Try again
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
"use client";

import { useRef, useState, type DragEvent, type ChangeEvent } from "react";
import { Camera, ImagePlus, Upload } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";

export function UploadDropzone({
  onFile,
  onOpenCamera,
  accept = "image/jpeg,image/png,image/webp",
  disabled,
  className,
  hint = "Drag & drop, paste, upload, or use camera",
}: {
  onFile: (file: File) => void;
  onOpenCamera?: () => void;
  accept?: string;
  disabled?: boolean;
  className?: string;
  hint?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function takeFile(file?: File | null) {
    if (!file || disabled) return;
    onFile(file);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    takeFile(e.dataTransfer.files?.[0]);
  }

  function onPaste(e: React.ClipboardEvent) {
    const item = [...e.clipboardData.items].find((i) =>
      i.type.startsWith("image/"),
    );
    const file = item?.getAsFile();
    if (file) {
      e.preventDefault();
      takeFile(file);
    }
  }

  function onChange(e: ChangeEvent<HTMLInputElement>) {
    takeFile(e.target.files?.[0]);
    e.target.value = "";
  }

  return (
    <div
      tabIndex={0}
      onPaste={onPaste}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      className={cn(
        "rounded-[var(--radius-card)] border-2 border-dashed px-4 py-8 text-center transition-colors",
        dragging
          ? "border-primary bg-primary-soft"
          : "border-border bg-surface",
        disabled && "opacity-50 pointer-events-none",
        className,
      )}
      aria-label="Upload image dropzone"
    >
      <ImagePlus className="mx-auto h-8 w-8 text-primary" aria-hidden />
      <p className="mt-3 text-sm font-medium">{hint}</p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="h-4 w-4" aria-hidden />
          Upload
        </Button>
        {onOpenCamera ? (
          <Button type="button" variant="secondary" size="sm" onClick={onOpenCamera}>
            <Camera className="h-4 w-4" aria-hidden />
            Camera
          </Button>
        ) : null}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="sr-only"
        onChange={onChange}
      />
    </div>
  );
}

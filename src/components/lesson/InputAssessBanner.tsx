"use client";

import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

const ISSUE_LABELS: Record<string, string> = {
  blurry: "The photo looks blurry",
  cut_off: "Part of the question may be cut off",
  multiple_questions: "There seem to be multiple questions",
  not_study_content: "This may not be study content",
  handwriting_unclear: "Handwriting is hard to read",
};

export function InputAssessBanner({
  issues,
  extractedText,
  onRetake,
  onProceed,
  className,
}: {
  issues: string[];
  extractedText?: string;
  onRetake: () => void;
  onProceed: () => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-amber-950",
        className,
      )}
      role="alert"
    >
      <p className="font-semibold">Let&apos;s check this photo</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
        {(issues.length ? issues : ["blurry"]).map((issue) => (
          <li key={issue}>{ISSUE_LABELS[issue] || issue}</li>
        ))}
      </ul>
      {extractedText ? (
        <p className="mt-2 text-sm text-amber-900/90">
          What I can see: {extractedText.slice(0, 180)}
          {extractedText.length > 180 ? "…" : ""}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" variant="secondary" onClick={onRetake}>
          Retake photo
        </Button>
        <Button type="button" onClick={onProceed}>
          Use what you can see
        </Button>
      </div>
    </div>
  );
}

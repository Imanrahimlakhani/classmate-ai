"use client";

import { TeacherPrepStage } from "@/components/teacher/TeacherPrepStage";

/** Session / gate loader — always the ClassMate prep stage, never grey bars. */
export function AuthLoadingSkeleton({
  label = "Loading your session",
}: {
  label?: string;
}) {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10">
      <TeacherPrepStage
        phase="understanding"
        progressPct={28}
        progressLabel={label}
        language="en"
        subject="ClassMate AI"
      />
    </div>
  );
}

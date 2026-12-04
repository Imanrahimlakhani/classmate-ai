import { Suspense } from "react";
import { LessonPageClient } from "./LessonPageClient";
import { TeacherPrepStage } from "@/components/teacher/TeacherPrepStage";

export default async function LessonPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-[1100px] px-4 py-8">
          <TeacherPrepStage
            phase="explaining"
            progressPct={20}
            progressLabel="Opening your lesson"
            language="en"
          />
        </div>
      }
    >
      <LessonPageClient lessonId={id} />
    </Suspense>
  );
}

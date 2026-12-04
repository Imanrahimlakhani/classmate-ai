import { Suspense } from "react";
import { LessonPageClient } from "./LessonPageClient";
import { Spinner } from "@/components/ui/Spinner";

export default async function LessonPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <Spinner label="Loading lesson" />
        </div>
      }
    >
      <LessonPageClient lessonId={id} />
    </Suspense>
  );
}

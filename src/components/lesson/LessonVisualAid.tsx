"use client";

import type { VisualAid } from "@/lib/schemas/lesson";
import { MermaidDiagram } from "@/components/lesson/MermaidDiagram";

export function LessonVisualAid({ aid }: { aid: VisualAid }) {
  return (
    <figure className="my-4 rounded-2xl border border-border bg-background/80 p-4">
      <figcaption className="text-sm font-medium mb-3">{aid.title}</figcaption>
      {aid.kind === "mermaid" ? (
        <MermaidDiagram source={aid.content} title={aid.title} />
      ) : (
        <div
          className="overflow-x-auto flex justify-center [&_svg]:max-w-full [&_svg]:h-auto"
          role="img"
          aria-label={aid.title}
          dangerouslySetInnerHTML={{ __html: aid.content }}
        />
      )}
      {aid.caption?.trim() ? (
        <p className="text-xs text-foreground-muted mt-3 text-center">
          {aid.caption}
        </p>
      ) : null}
    </figure>
  );
}

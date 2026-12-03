"use client";

import { useEffect, useId, useState } from "react";

export function MermaidDiagram({
  source,
  title,
}: {
  source: string;
  title?: string;
}) {
  const reactId = useId().replace(/:/g, "");
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function render() {
      try {
        const mermaid = (await import("mermaid")).default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: "neutral",
          fontFamily: "inherit",
        });
        const id = `mermaid-${reactId}-${Math.random().toString(36).slice(2, 7)}`;
        const { svg: rendered } = await mermaid.render(id, source.trim());
        if (!cancelled) {
          setSvg(rendered);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setSvg(null);
          setError(
            err instanceof Error ? err.message : "Could not render diagram.",
          );
        }
      }
    }
    void render();
    return () => {
      cancelled = true;
    };
  }, [source, reactId]);

  if (error) {
    return (
      <pre className="text-xs text-foreground-muted whitespace-pre-wrap overflow-x-auto rounded-xl border border-border bg-background p-3">
        {source}
      </pre>
    );
  }

  if (!svg) {
    return (
      <p className="text-sm text-foreground-muted py-6 text-center">
        Drawing diagram…
      </p>
    );
  }

  return (
    <div
      className="overflow-x-auto flex justify-center [&_svg]:max-w-full"
      role="img"
      aria-label={title || "Lesson diagram"}
      // Mermaid output is sanitized with securityLevel strict
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

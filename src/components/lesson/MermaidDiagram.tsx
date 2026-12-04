"use client";

import { useEffect, useId, useRef, useState } from "react";

let mermaidReady: Promise<typeof import("mermaid").default> | null = null;

function getMermaid() {
  if (!mermaidReady) {
    mermaidReady = import("mermaid").then((mod) => {
      const mermaid = mod.default;
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        theme: "neutral",
        fontFamily: "inherit",
      });
      return mermaid;
    });
  }
  return mermaidReady;
}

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
  const attemptRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const attempt = ++attemptRef.current;

    async function render() {
      try {
        const mermaid = await getMermaid();
        const id = `mermaid-${reactId}-${attempt}`;
        const renderPromise = mermaid.render(id, source.trim());
        const timeoutPromise = new Promise<never>((_, reject) => {
          window.setTimeout(
            () => reject(new Error("Diagram render timed out")),
            8_000,
          );
        });
        const { svg: rendered } = await Promise.race([
          renderPromise,
          timeoutPromise,
        ]);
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
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

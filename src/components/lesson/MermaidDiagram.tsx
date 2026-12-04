"use client";

import { useEffect, useId, useRef, useState } from "react";

const RENDER_TIMEOUT_MS = 30_000;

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
  const [drawing, setDrawing] = useState(true);
  const attemptRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const attempt = ++attemptRef.current;
    setDrawing(true);
    setError(null);
    setSvg(null);

    async function render() {
      try {
        const mermaid = await Promise.race([
          getMermaid(),
          new Promise<never>((_, reject) => {
            window.setTimeout(
              () => reject(new Error("Diagram library load timed out")),
              RENDER_TIMEOUT_MS,
            );
          }),
        ]);
        if (cancelled || attempt !== attemptRef.current) return;

        const id = `mermaid-${reactId}-${attempt}`;
        const renderPromise = mermaid.render(id, source.trim());
        const timeoutPromise = new Promise<never>((_, reject) => {
          window.setTimeout(
            () => reject(new Error("Diagram render timed out")),
            RENDER_TIMEOUT_MS,
          );
        });
        const { svg: rendered } = await Promise.race([
          renderPromise,
          timeoutPromise,
        ]);
        if (!cancelled && attempt === attemptRef.current) {
          setSvg(rendered);
          setError(null);
          setDrawing(false);
        }
      } catch (err) {
        if (!cancelled && attempt === attemptRef.current) {
          setSvg(null);
          setError(
            err instanceof Error ? err.message : "Could not render diagram.",
          );
          setDrawing(false);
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
      <div className="space-y-2">
        <p className="text-xs text-amber-800 rounded-lg bg-amber-50 border border-amber-100 px-3 py-2">
          Diagram preview unavailable — showing the source instead.
        </p>
        <pre className="text-xs text-foreground-muted whitespace-pre-wrap overflow-x-auto rounded-xl border border-border bg-background p-3">
          {source}
        </pre>
      </div>
    );
  }

  if (drawing || !svg) {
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

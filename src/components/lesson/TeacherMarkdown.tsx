"use client";

import type { Components } from "react-markdown";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { MermaidDiagram } from "@/components/lesson/MermaidDiagram";

function normalizeTeacherText(input: string): string {
  // Protect math spans so \text / \times / \neq are not destroyed by unescape.
  const slots: string[] = [];
  const protectedValue = input.replace(
    /(\$\$[\s\S]+?\$\$|\$[^$\n]+\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\])/g,
    (match) => {
      const i = slots.length;
      slots.push(match);
      return `\u0000MATH${i}\u0000`;
    },
  );

  const unescaped = protectedValue
    .replace(/\\r\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\r\n/g, "\n")
    .trim();

  return unescaped.replace(/\u0000MATH(\d+)\u0000/g, (_, index: string) => {
    return slots[Number(index)] ?? "";
  });
}

export function TeacherMarkdown({ content }: { content: string }) {
  const text = normalizeTeacherText(content);
  if (!text) return null;

  const components: Components = {
    h1: ({ children }) => (
      <h3 className="font-display text-xl font-semibold mt-4 mb-2">
        {children}
      </h3>
    ),
    h2: ({ children }) => (
      <h3 className="font-display text-lg font-semibold mt-4 mb-2">
        {children}
      </h3>
    ),
    h3: ({ children }) => (
      <h4 className="font-display text-base font-semibold mt-3 mb-2">
        {children}
      </h4>
    ),
    p: ({ children }) => <p className="my-3">{children}</p>,
    ul: ({ children }) => (
      <ul className="my-3 list-disc pl-5 space-y-1">{children}</ul>
    ),
    ol: ({ children }) => (
      <ol className="my-3 list-decimal pl-5 space-y-1">{children}</ol>
    ),
    li: ({ children }) => <li className="leading-7">{children}</li>,
    strong: ({ children }) => (
      <strong className="font-semibold text-foreground">{children}</strong>
    ),
    code: ({ className, children, ...props }) => {
      const textContent = String(children).replace(/\n$/, "");
      const lang = /language-(\w+)/.exec(className || "")?.[1];
      const isBlock = Boolean(lang) || textContent.includes("\n");

      if (lang === "mermaid" || (isBlock && textContent.trim().startsWith("flowchart"))) {
        return (
          <div className="my-3 rounded-2xl border border-border bg-background p-3">
            <MermaidDiagram source={textContent} />
          </div>
        );
      }

      if (isBlock) {
        return (
          <pre className="my-3 overflow-x-auto rounded-xl border border-border bg-background p-3 text-sm">
            <code className={className} {...props}>
              {children}
            </code>
          </pre>
        );
      }

      return (
        <code
          className="rounded bg-background px-1.5 py-0.5 text-sm border border-border"
          {...props}
        >
          {children}
        </code>
      );
    },
    pre: ({ children }) => <>{children}</>,
    img: ({ src, alt }) =>
      src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt || "Lesson illustration"}
          className="my-4 max-h-80 w-full rounded-2xl border border-border object-contain bg-background"
        />
      ) : null,
  };

  return (
    <div className="teacher-md text-[15px] sm:text-base leading-7 text-foreground">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={components}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}

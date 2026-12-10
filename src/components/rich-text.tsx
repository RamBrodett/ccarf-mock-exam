import { Fragment, type ReactNode } from "react";

/** Inline `code` spans. */
function inline(text: string): ReactNode[] {
  return text.split(/(`[^`]+`)/g).map((part, i) =>
    part.startsWith("`") && part.endsWith("`") && part.length > 2 ? <code key={i}>{part.slice(1, -1)}</code> : <Fragment key={i}>{part}</Fragment>,
  );
}

/**
 * Renders question text: blank-line separated paragraphs, `inline code`, and ``` fenced blocks.
 * Everything is rendered as React text nodes, so nothing in the question bank can inject HTML.
 */
export function RichText({ text, className }: { text: string; className?: string }) {
  const parts = text.split(/(```[\s\S]*?```)/g).filter((p) => p.trim().length > 0);
  return (
    <div className={className ? `rt ${className}` : "rt"}>
      {parts.map((part, i) => {
        if (part.startsWith("```")) {
          const body = part.replace(/^```[^\n]*\n?/, "").replace(/```$/, "").replace(/\n$/, "");
          return (
            <pre key={i}>
              <code>{body}</code>
            </pre>
          );
        }
        return part
          .split(/\n{2,}/)
          .filter((p) => p.trim())
          .map((para, j) => <p key={`${i}-${j}`}>{inline(para.trim())}</p>);
      })}
    </div>
  );
}

/** Same inline-code handling for short strings (options, chips) where a <p> would be wrong. */
export function Inline({ text }: { text: string }) {
  return <>{inline(text)}</>;
}

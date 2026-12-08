import type { ReactNode } from "react";

import { SmallRule } from "./cronache-ornaments";
import type { CronacheBlock } from "@/lib/cronache/content";

/** Renders only the inline formatting the journal generator actually emits. */
function inline(text: string): ReactNode[] {
  const parts = text
    .split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|_[^_\n]+_)/g)
    .filter(Boolean);

  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return <em key={index}>{part.slice(1, -1)}</em>;
    }
    if (part.startsWith("_") && part.endsWith("_")) {
      return <em key={index}>{part.slice(1, -1)}</em>;
    }
    return part;
  });
}

export function CronacheIssueBody({
  blocks,
  firstParagraphIndex,
}: {
  blocks: CronacheBlock[];
  firstParagraphIndex: number;
}) {
  return (
    <div className="cronache-issue-body">
      {blocks.map((block, index) => {
        switch (block.kind) {
          case "heading":
            return (
              <h3 className="cronache-issue-subheading" key={index}>
                {inline(block.text)}
              </h3>
            );
          case "rule":
            return <SmallRule className="cronache-body-rule" key={index} />;
          case "quote":
            return (
              <blockquote className="cronache-pull-quote" key={index}>
                {inline(block.text)}
              </blockquote>
            );
          case "list":
            return (
              <ul className="cronache-issue-list" key={index}>
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex}>{inline(item)}</li>
                ))}
              </ul>
            );
          default:
            return (
              <p
                className={
                  index === firstParagraphIndex
                    ? "cronache-issue-dropcap"
                    : undefined
                }
                key={index}
              >
                {inline(block.text)}
              </p>
            );
        }
      })}
    </div>
  );
}

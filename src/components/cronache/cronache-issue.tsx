import {
  CornerRosette,
  FlourishDivider,
  IssueDiamond,
  SmallRule,
} from "./cronache-ornaments";
import { CronacheIssueBody } from "./cronache-issue-body";
import {
  cronachePlainText,
  parseCronacheContent,
} from "@/lib/cronache/content";
import { formatCronacheTimestamp, formatCronacheWeek, formatIssueNumber } from "@/lib/cronache/format";
import type { CronacheEntry } from "@/lib/cronache/types";

/** One printed issue of the weekly newspaper, collapsed until opened. */
export function CronacheIssue({
  entry,
  issueNumber,
}: {
  entry: CronacheEntry;
  issueNumber: number;
}) {
  const blocks = parseCronacheContent(entry.content);
  const first = blocks[0];
  const kicker =
    first && first.kind === "paragraph" &&
    cronachePlainText(first.text).toUpperCase().startsWith("CRONACHE DI BIRRE")
      ? first.text
      : null;
  const bodyBlocks = kicker ? blocks.slice(1) : blocks;
  const firstParagraphIndex = bodyBlocks.findIndex(
    (block) => block.kind === "paragraph",
  );

  return (
    <details className="cronache-entry cronache-issue">
      <summary className="cronache-issue-summary" data-sfx="journal">
        <span className="cronache-summary-number">
          {formatIssueNumber(issueNumber)}
        </span>
        <IssueDiamond className="cronache-issue-diamond" />
        <span className="cronache-summary-week">
          {formatCronacheWeek(entry.weekStart)}
        </span>
        <span className="cronache-summary-chevron" aria-hidden="true">
          ⌄
        </span>
      </summary>

      <CornerRosette className="cronache-corner cronache-corner-tl" />
      <CornerRosette className="cronache-corner cronache-corner-tr" />
      <CornerRosette className="cronache-corner cronache-corner-bl" />
      <CornerRosette className="cronache-corner cronache-corner-br" />

      <div className="cronache-issue-inner">
        {entry.generator === "stub" ? (
          <p className="cronache-demo-chip">Modalità dimostrativa · AI non configurata</p>
        ) : null}

        <FlourishDivider className="cronache-divider" />

        {kicker ? (
          <p className="cronache-issue-kicker">{cronachePlainText(kicker)}</p>
        ) : null}
        <SmallRule className="cronache-issue-rule" />

        <CronacheIssueBody
          blocks={bodyBlocks}
          firstParagraphIndex={firstParagraphIndex}
        />

        <FlourishDivider className="cronache-divider cronache-issue-footer-flourish" />

        <footer className="cronache-issue-imprint">
          <span>Pubblicata il {formatCronacheTimestamp(entry.publishedAt)}</span>
          <span>Redatta il {formatCronacheTimestamp(entry.generatedAt)}</span>
        </footer>
      </div>
    </details>
  );
}

import {
  CornerRosette,
  FlourishDivider,
  IssueDiamond,
  SmallRule,
} from "./cronache-ornaments";
import { formatCronacheTimestamp, formatCronacheWeek, formatIssueNumber } from "@/lib/cronache/format";
import type { CronacheEntry } from "@/lib/cronache/types";

function splitParagraphs(content: string): string[] {
  return content
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean);
}

/** One printed issue of the weekly newspaper, built from existing journal text. */
export function CronacheIssue({ entry }: { entry: CronacheEntry }) {
  const paragraphs = splitParagraphs(entry.content);
  const firstLine = paragraphs[0] ?? "";
  const kicker = firstLine.toUpperCase().startsWith("CRONACHE DI BIRRE")
    ? firstLine
    : null;
  const body = kicker ? paragraphs.slice(1) : paragraphs;
  const firstBodyIndex = body.findIndex((paragraph) => !paragraph.startsWith("“"));

  return (
    <article className="cronache-entry cronache-issue" aria-labelledby={`issue-${entry.weekStart}`}>
      <CornerRosette className="cronache-corner cronache-corner-tl" />
      <CornerRosette className="cronache-corner cronache-corner-tr" />
      <CornerRosette className="cronache-corner cronache-corner-bl" />
      <CornerRosette className="cronache-corner cronache-corner-br" />

      <div className="cronache-issue-inner">
        <div className="cronache-issue-meta">
          <span>{formatIssueNumber(entry.weekStart)}</span>
          <IssueDiamond className="cronache-issue-diamond" />
          <span>{formatCronacheWeek(entry.weekStart)}</span>
        </div>

        {entry.generator === "stub" ? (
          <p className="cronache-demo-chip">Modalità dimostrativa · AI non configurata</p>
        ) : null}

        <FlourishDivider className="cronache-divider" />

        {kicker ? <p className="cronache-issue-kicker">{kicker}</p> : null}
        <h2 id={`issue-${entry.weekStart}`} className="cronache-issue-heading">
          {formatCronacheWeek(entry.weekStart)}
        </h2>
        <SmallRule className="cronache-issue-rule" />

        <div className="cronache-issue-body">
          {body.map((paragraph, index) => {
            if (paragraph.startsWith("“")) {
              return (
                <blockquote className="cronache-pull-quote" key={`${entry.weekStart}-${index}`}>
                  {paragraph}
                </blockquote>
              );
            }

            return (
              <p
                className={index === firstBodyIndex ? "cronache-issue-dropcap" : undefined}
                key={`${entry.weekStart}-${index}`}
              >
                {paragraph}
              </p>
            );
          })}
        </div>

        <FlourishDivider className="cronache-divider cronache-issue-footer-flourish" />

        <footer className="cronache-issue-imprint">
          <span>Pubblicata il {formatCronacheTimestamp(entry.publishedAt)}</span>
          <span>Redatta il {formatCronacheTimestamp(entry.generatedAt)}</span>
        </footer>
      </div>
    </article>
  );
}

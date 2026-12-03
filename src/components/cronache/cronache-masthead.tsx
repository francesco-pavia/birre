import { FlourishDivider, SmallRule } from "./cronache-ornaments";

/** Newspaper masthead for the Cronache di Birre archive. */
export function CronacheMasthead() {
  return (
    <header className="cronache-masthead">
      <FlourishDivider className="cronache-divider cronache-masthead-opening" />

      <h1 className="cronache-title">Cronache di Birre</h1>
      <p className="cronache-subtitle">
        Ogni lunedì alle 12:00 una nuova cronaca ripercorre la settimana del gruppo.
      </p>

      <SmallRule className="cronache-small-rule" />
    </header>
  );
}

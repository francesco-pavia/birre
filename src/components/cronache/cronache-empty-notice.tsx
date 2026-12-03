import Link from "next/link";

import {
  CornerRosette,
  FlourishDivider,
  SmallRule,
} from "./cronache-ornaments";

/** Antique newspaper announcement shown before the first published issue. */
export function CronacheEmptyNotice() {
  return (
    <section className="cronache-empty-notice" aria-labelledby="cronache-empty-title">
      <CornerRosette className="cronache-corner cronache-corner-tl" />
      <CornerRosette className="cronache-corner cronache-corner-tr" />
      <CornerRosette className="cronache-corner cronache-corner-bl" />
      <CornerRosette className="cronache-corner cronache-corner-br" />

      <div className="cronache-notice-inner">
        <FlourishDivider className="cronache-notice-flourish" />

        <h2 id="cronache-empty-title">La prima cronaca arriva presto</h2>
        <SmallRule className="cronache-notice-rule" />

        <p>
          Non è ancora stata pubblicata nessuna Cronaca. Torna lunedì alle 12:00 oppure
          controlla più tardi.
        </p>

        <Link className="cronache-editorial-link" href="/" aria-label="Torna alla Home">
          <span aria-hidden="true">👉</span> Torna alla Home
        </Link>

        <FlourishDivider className="cronache-notice-flourish cronache-notice-flourish-bottom" />
      </div>
    </section>
  );
}

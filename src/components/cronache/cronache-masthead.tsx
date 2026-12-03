import Image from "next/image";

import { FlourishDivider, SmallRule } from "./cronache-ornaments";

/** Newspaper masthead for the Cronache di Birre archive. */
export function CronacheMasthead() {
  return (
    <header className="cronache-masthead">
      <div className="cronache-masthead-top">
        <Image
          className="cronache-masthead-emblem"
          src="/cronache-icon.webp"
          alt=""
          width={96}
          height={96}
          priority
        />
        <p className="cronache-masthead-brand">Birre Calde</p>
      </div>

      <FlourishDivider className="cronache-divider" />

      <h1 className="cronache-title">Cronache di Birre</h1>
      <p className="cronache-subtitle">
        Ogni lunedì alle 12:00 una nuova cronaca ripercorre la settimana del gruppo.
      </p>

      <SmallRule className="cronache-small-rule" />
    </header>
  );
}

import Link from "next/link";
import { demoEvents } from "@/lib/demo-data";
import { PageHeading, SectionHeading } from "@/components/ui";

export default function HomePage() {
  const nextEvent = demoEvents[0];
  return (
    <>
      <PageHeading eyebrow="MERCOLEDÌ 18 NOVEMBRE" title="Home" action={<span className="season-chip">✦ Stagione di novembre</span>} />
      <section className="summary-strip" aria-label="Il tuo riepilogo">
        <div><span className="metric-label">LE TUE BIRRE</span><strong className="metric-value">860</strong><span className="muted">questo mese</span></div>
        <div><span className="metric-label">CLASSIFICA</span><strong className="metric-value">3<span className="ordinal">°</span></strong><span className="muted">su 8 amici</span></div>
        <div><span className="metric-label">SQUADRA</span><strong className="team-label birre-text">Birre</strong><span className="muted">Settimana 47</span></div>
      </section>

      <section className="daily-hero" aria-labelledby="daily-heading">
        <div className="daily-photo-art" role="img" aria-label="Illustrazione dimostrativa di una foto di gruppo"><span className="sun-disc"/><span className="hill hill-one"/><span className="hill hill-two"/><span className="photo-caption">ALBUM DI GRUPPO · 2023</span><span className="photo-people">●　●　●　●</span></div>
        <div className="daily-copy"><div className="eyebrow">FOTO DEL GIORNO <span className="live-dot"/> IN CORSO</div><h2 id="daily-heading">Quando è stata scattata?</h2><p>Indovina mese e anno della foto. Una risposta, 50 Birre se ci prendi.</p><Link className="button button-dark" href="/play">Fai la tua ipotesi <span aria-hidden="true">↗</span></Link><span className="daily-footnote">5 di 8 hanno già risposto</span></div>
      </section>

      <div className="content-grid">
        <section className="panel team-panel">
          <SectionHeading eyebrow="FINO A DOMENICA" title="La sfida tra squadre" link="/play" linkLabel="Apri Gioca" />
          <p className="panel-subtitle">Passi di squadra · vince chi ne raccoglie di più</p>
          <div className="versus-board"><div className="team-score"><span className="team-name birre-text"><i className="team-dot birre-dot"/>Birre <b className="you-tag">TU</b></span><strong>42.680</strong><small>passi</small><span className="score-line"><i style={{ width: "62%" }}/></span></div><span className="versus">VS</span><div className="team-score"><span className="team-name salsicce-text"><i className="team-dot salsicce-dot"/>Salsicce</span><strong>38.920</strong><small>passi</small><span className="score-line coral-line"><i style={{ width: "56%" }}/></span></div></div>
          <div className="panel-foot"><span><i className="live-dot"/> 2 sfide in corso</span><span>Termina domenica alle 23:59</span></div>
        </section>
        <section className="panel event-panel">
          <SectionHeading eyebrow="PROSSIMO EVENTO" title="Una cosa bella" link="/events" linkLabel="Tutti gli eventi" />
          <div className="event-preview"><div className="date-stamp"><strong>28</strong><span>NOV</span></div><div><h3>{nextEvent.title}</h3><p>{nextEvent.day} · {nextEvent.time}<br/>{nextEvent.location}</p></div></div>
          <div className="panel-foot"><span>5 amici ci sono</span><Link className="text-link" href="/events">Rispondi all’invito ↗</Link></div>
        </section>
      </div>

      <section className="activity-panel panel">
        <SectionHeading eyebrow="DAL GRUPPO" title="È successo" link="/ranking" linkLabel="Classifica" />
        <div className="activity-list"><Activity name="Lucia" text="ha votato nel sondaggio" time="12 minuti fa" amount="+25" color="coral"/><Activity name="Giulia" text="ha completato la sfida di squadra" time="1 ora fa · Salsicce" amount="+200" color="blue"/></div>
      </section>
    </>
  );
}

function Activity({name,text,time,amount,color}:{name:string;text:string;time:string;amount:string;color:string}) {
  return <div className="activity-row"><span className={`avatar avatar-${color}`}>{name[0]}</span><p><strong>{name}</strong> {text}<small>{time}</small></p><span className="activity-points">{amount}</span></div>;
}

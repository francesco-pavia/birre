"use client";

import { useState } from "react";

import { DailyPhoto, PhotoProposal } from "@/components/daily-photo";
import { DailyPoll, PollProposal } from "@/components/daily-poll";
import { SectionHeading } from "@/components/ui";
import type { DailyActivityView } from "@/lib/daily/data";

export function PlayScreen({ daily }: { daily: DailyActivityView | null }) {
  const [toast,setToast] = useState("");
  const [modal,setModal] = useState<"challenge"|"game"|null>(null);
  const [challengeType,setChallengeType] = useState("daily");
  const [customs,setCustoms] = useState<string[]>([]);
  const announce=(message:string)=>{setToast(message);window.setTimeout(()=>setToast(""),2600);};

  function submitChallenge(formData:FormData) {
    const title=String(formData.get("title")||"").trim();
    if(!title) return;
    setCustoms((items)=>[title,...items]);setModal(null);announce("Proposta aggiunta al pool dimostrativo.");
  }

  return <>
    {toast&&<div className="toast" role="status">{toast}</div>}
    <div className="play-intro"><p>Una cosa al giorno, due sfide a settimana, una partita quando vuoi.</p><button className="button button-dark" type="button" onClick={()=>setModal("challenge")}>＋ Proponi una sfida</button></div>
    <section className="play-section"><SectionHeading eyebrow="OGGI" title="Attività del giorno"/>{daily?(daily.kind==="photo"?<DailyPhoto activity={daily}/>:<DailyPoll activity={daily}/>):<div className="empty-pool"><span>✦</span><p>Nessuna attività nel pool per oggi. Proponi una foto o un sondaggio qui sotto: il sorteggio sceglie per tutto il gruppo.</p></div>}<div className="proposal-row"><PhotoProposal/><PollProposal/></div></section>

    <section className="play-section"><SectionHeading eyebrow="SETTIMANA 47 · 16—22 NOV" title="Sfide di squadra"/><p className="muted section-description">200 punti per ogni sfida completata dalla squadra.</p><div className="challenge-grid"><article className="challenge-card head-to-head"><span className="challenge-kind">TESTA A TESTA</span><div className="challenge-symbol">↗</div><h3>Passi di squadra</h3><p>La squadra con più passi totali vince. Stesso obiettivo per tutti.</p><div className="challenge-metric"><span><b>42.680</b><small>Birre · passi</small></span><i>VS</i><span><b>38.920</b><small>Salsicce · passi</small></span></div><div className="score-line"><i style={{width:"62%"}}/></div><button className="button button-outline" type="button" onClick={()=>announce("Contributo registrato nella demo.")}>Aggiungi i tuoi passi</button></article><article className="challenge-card within-team"><span className="challenge-kind">DENTRO LA SQUADRA</span><div className="challenge-symbol">✓</div><h3>La foto di squadra</h3><p>Una foto con almeno 3 persone della tua squadra, entro domenica.</p><div className="team-proof"><span className="mini-avatars">M　L　G　+2</span><strong>Birre: quasi fatta</strong></div><button className="button button-outline" type="button" onClick={()=>announce("Prova inviata · in attesa del controllo del Salsicciaro Maggiore.")}>Carica prova</button></article></div></section>

    <section className="play-section"><SectionHeading eyebrow="QUANDO VUOI" title="Partite speciali"/><p className="muted section-description">Crea una partita e invita chi vuoi. Si comincia quando tutti accettano.</p><div className="special-grid"><SpecialCard icon="◉" title="Bet" text="Fate una scommessa, le quote cambiano con le puntate." onClick={()=>setModal("game")}/><SpecialCard icon="◌" title="Ruota" text="Estrai un nome tra i partecipanti." onClick={()=>setModal("game")}/><SpecialCard icon="?" title="Impostore" text="Scoprite chi ha ricevuto il ruolo segreto." onClick={()=>setModal("game")}/></div></section>

    <section className="play-section pool-section"><SectionHeading eyebrow="POOL DEL GRUPPO" title="Sfide proposte"/><p className="muted section-description">Tutti possono proporre un’attività; il sorteggio sceglie dal pool.</p>{customs.length===0?<div className="empty-pool"><span>✦</span><p>Le tue proposte appariranno qui insieme a quelle del gruppo.</p><button className="text-link" type="button" onClick={()=>setModal("challenge")}>Aggiungi la prima sfida ↗</button></div>:<ul className="custom-list">{customs.map((item,index)=><li key={`${item}-${index}`}><span className="pool-type">{challengeType==="daily"?"Sfida del giorno":"Sfida di squadra"}</span><strong>{item}</strong><span className="pool-status">Nel pool</span></li>)}</ul>}</section>

    {modal&&<div className="modal-backdrop" role="presentation" onMouseDown={(event)=>{if(event.target===event.currentTarget)setModal(null);}}><section className="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="modal-title"><button className="modal-close" onClick={()=>setModal(null)} aria-label="Chiudi" type="button">×</button>{modal==="challenge"?<><span className="eyebrow">POOL DEL GRUPPO</span><h2 id="modal-title">Proponi una sfida</h2><p className="muted">Obiettivo e ricompensa si bloccano quando invii la proposta.</p><form action={submitChallenge} className="form-stack"><label className="field"><span>Tipo di sfida</span><select value={challengeType} onChange={(e)=>setChallengeType(e.target.value)}><option value="daily">Sfida del giorno</option><option value="head">Team · testa a testa</option><option value="within">Team · dentro la squadra</option></select></label><label className="field"><span>Nome della sfida</span><input name="title" required maxLength={90} placeholder="Es. Passeggiata di gruppo"/></label><label className="field"><span>Obiettivo misurabile e verifica</span><textarea name="criteria" required placeholder="Come si completa? Quale prova serve?"/></label>{challengeType==="daily"&&<label className="field"><span>Ricompensa</span><select name="reward"><option>25 Birre</option><option>50 Birre</option><option>100 Birre</option></select></label>}<button className="button button-dark full-width" type="submit">Aggiungi al pool</button></form></>:<><span className="eyebrow">PARTITE SPECIALI</span><h2 id="modal-title">Crea una partita</h2><p className="muted">Scegli un gioco: gli inviti sono simulati in questa anteprima.</p><div className="game-pick-list"><button onClick={()=>announce("Bet demo: specifica opzioni e chiusura in una prossima versione.")} type="button">◉ <span><strong>Bet</strong><small>Domanda e puntate Birre</small></span></button><button onClick={()=>announce("Ruota demo: scegli i partecipanti nella prossima versione.")} type="button">◌ <span><strong>Ruota</strong><small>Estrazione di un partecipante</small></span></button><button onClick={()=>announce("Impostore demo: scegli i partecipanti nella prossima versione.")} type="button">? <span><strong>Impostore</strong><small>Ruoli segreti e voto</small></span></button></div><p className="modal-note">La partita reale parte dopo l’accettazione degli inviti.</p></>}</section></div>}
  </>;
}

function SpecialCard({icon,title,text,onClick}:{icon:string;title:string;text:string;onClick:()=>void}) { return <article className="special-card"><span className="special-icon">{icon}</span><h3>{title}</h3><p>{text}</p><button className="text-link" type="button" onClick={onClick}>Crea partita ↗</button></article>; }

"use client";

import { useState } from "react";
import { demoEvents } from "@/lib/demo-data";
import { SectionHeading } from "@/components/ui";

export function EventsScreen() {
  const [responses,setResponses] = useState<Record<string,string>>({ aperitivo:"yes", cena:"maybe", gita:"no" });
  return <div className="events-layout"><section className="panel"><SectionHeading eyebrow="IN PROGRAMMA" title="Prossimi eventi"/><div className="event-list">{demoEvents.map((event)=><article className="event-card" key={event.id}><div className="date-stamp"><strong>{event.date.split(" ")[0]}</strong><span>{event.date.split(" ")[1].slice(0,3).toUpperCase()}</span></div><div className="event-details"><span className="eyebrow">{event.day} · {event.time}</span><h3>{event.title}</h3><p>{event.location}</p><small>{event.going} persone hanno risposto</small></div><div className="rsvp-control"><label htmlFor={`rsvp-${event.id}`}>La tua risposta</label><select id={`rsvp-${event.id}`} value={responses[event.id]} onChange={(e)=>setResponses((current)=>({...current,[event.id]:e.target.value}))}><option value="yes">Ci sono</option><option value="maybe">Forse</option><option value="no">Non ci sono</option></select></div></article>)}</div></section><aside className="panel event-note"><span className="eyebrow">COME FUNZIONA</span><h2>Un posto per organizzarsi.</h2><p>Eventi serve a proporre un piano e raccogliere le risposte. Per parlarne, il gruppo continua a usare la chat di sempre.</p><span className="event-note-mark">✳</span></aside></div>;
}

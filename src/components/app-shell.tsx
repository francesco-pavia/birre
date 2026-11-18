"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const destinations = [
  { href: "/", label: "Home", icon: "⌂" },
  { href: "/play", label: "Gioca", icon: "✳" },
  { href: "/events", label: "Eventi", icon: "▦" },
  { href: "/ranking", label: "Classifica", icon: "↗" },
  { href: "/profile", label: "Profilo", icon: "◉" },
];

export function AppShell({children}:{children:ReactNode}) {
  const pathname = usePathname();
  return <div className="app-frame">
    <aside className="desktop-sidebar">
      <Link className="brand-lockup" href="/" aria-label="Birre Calde, Home"><Image className="brand-logo" src="/birre-logo.png" alt="" width={42} height={42}/><span>Birre<br/>Calde</span></Link>
      <nav className="side-nav" aria-label="Navigazione principale">{destinations.map((item)=>{const active=pathname===item.href;return <Link key={item.href} href={item.href} className={`nav-item ${active?"active":""}`} aria-current={active?"page":undefined}><span className="nav-icon" aria-hidden="true">{item.icon}</span>{item.label}</Link>;})}</nav>
      <div className="sidebar-bottom"><div className="group-stamp"><span>✳</span><div><strong>Il gruppo</strong><small>8 membri · privato</small></div></div><Link className="signed-in" href="/profile"><span className="avatar avatar-gold">M</span><span><strong>Marco</strong><small>Birre · membro</small></span></Link></div>
    </aside>
    <div className="main-column">
      <div className="demo-banner"><span className="demo-indicator"/> Anteprima interattiva · dati dimostrativi</div>
      <header className="mobile-header"><Link className="brand-lockup compact" href="/"><Image className="brand-logo" src="/birre-logo.png" alt="" width={32} height={32}/><span>Birre Calde</span></Link><Link className="avatar avatar-gold" href="/profile" aria-label="Apri profilo">M</Link></header>
      <main className="main-content">{children}<footer className="app-footer">Birre Calde · anteprima privata del gruppo</footer></main>
      <nav className="bottom-nav" aria-label="Navigazione principale">{destinations.map((item)=>{const active=pathname===item.href;return <Link key={item.href} href={item.href} className={`bottom-nav-item ${active?"active":""}`} aria-current={active?"page":undefined}><span className="nav-icon" aria-hidden="true">{item.icon}</span><span>{item.label}</span></Link>;})}</nav>
    </div>
  </div>;
}

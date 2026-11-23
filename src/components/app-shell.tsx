"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { signOutAction } from "@/app/(auth)/actions";
import { ROLE_LABELS, isAdminRole } from "@/lib/auth/roles";
import type { MemberRole } from "@/lib/supabase/database.types";

const destinations = [
  { href: "/", label: "Home", icon: "⌂" },
  { href: "/play", label: "Gioca", icon: "✳" },
  { href: "/events", label: "Eventi", icon: "▦" },
  { href: "/ranking", label: "Classifica", icon: "↗" },
  { href: "/profile", label: "Profilo", icon: "◉" },
];

export type ShellMember = {
  displayName: string;
  role: MemberRole;
  email: string | null;
};

function initialOf(name: string): string {
  return Array.from(name.trim())[0]?.toUpperCase() ?? "?";
}

export function AppShell({ children, member }: { children: ReactNode; member: ShellMember }) {
  const pathname = usePathname();
  const initial = initialOf(member.displayName);
  const showAdmin = isAdminRole(member.role);

  return (
    <div className="app-frame">
      <a className="skip-link" href="#main-content">
        Vai al contenuto
      </a>
      <aside className="desktop-sidebar">
        <Link className="brand-lockup" href="/" aria-label="Birre Calde, Home">
          <Image className="brand-logo" src="/birre-logo.png" alt="" width={42} height={42} />
          <span>
            Birre
            <br />
            Calde
          </span>
        </Link>
        <nav className="side-nav" aria-label="Navigazione principale">
          {destinations.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-item ${active ? "active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                <span className="nav-icon" aria-hidden="true">
                  {item.icon}
                </span>
                {item.label}
              </Link>
            );
          })}
          {showAdmin ? (
            <Link
              href="/admin"
              className={`nav-item ${pathname === "/admin" ? "active" : ""}`}
              aria-current={pathname === "/admin" ? "page" : undefined}
            >
              <span className="nav-icon" aria-hidden="true">
                ⚙
              </span>
              Gestione
            </Link>
          ) : null}
        </nav>
        <div className="sidebar-bottom">
          <div className="group-stamp">
            <span aria-hidden="true">✳</span>
            <div>
              <strong>Il gruppo</strong>
              <small>Privato · su invito</small>
            </div>
          </div>
          <Link className="signed-in" href="/profile">
            <span className="avatar avatar-gold">{initial}</span>
            <span>
              <strong>{member.displayName}</strong>
              <small>{ROLE_LABELS[member.role]}</small>
            </span>
          </Link>
          <form action={signOutAction} className="shell-signout">
            <button className="text-link" type="submit">
              Esci
            </button>
          </form>
        </div>
      </aside>
      <div className="main-column">
        <div className="demo-banner">
          <span className="demo-indicator" /> Gruppo privato · giochi e punteggi reali
        </div>
        <header className="mobile-header">
          <Link className="brand-lockup compact" href="/">
            <Image className="brand-logo" src="/birre-logo.png" alt="" width={32} height={32} />
            <span>Birre Calde</span>
          </Link>
          <div className="mobile-header-actions">
            {showAdmin ? (
              <Link className="header-admin-link" href="/admin">
                Gestione
              </Link>
            ) : null}
            <Link className="avatar avatar-gold" href="/profile" aria-label="Apri profilo">
              {initial}
            </Link>
          </div>
        </header>
        <main className="main-content" id="main-content" tabIndex={-1}>
          {children}
          <footer className="app-footer">Birre Calde · gruppo privato</footer>
        </main>
        <nav className="bottom-nav" aria-label="Navigazione principale">
          {destinations.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`bottom-nav-item ${active ? "active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                <span className="nav-icon" aria-hidden="true">
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

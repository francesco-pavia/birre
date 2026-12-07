"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { signOutAction } from "@/app/(auth)/actions";
import { BeerTransition } from "@/components/beer-transition";
import { RoleBadge } from "@/components/role-badge";
import { isAdminRole } from "@/lib/auth/roles";
import type { MemberRole } from "@/lib/supabase/database.types";
import { useBeerNavigation } from "@/lib/ui/use-beer-navigation";

type NavIconName = "home" | "dice" | "calendar" | "trophy" | "user" | "settings";

const destinations: { href: string; label: string; icon: NavIconName }[] = [
  { href: "/events", label: "Eventi", icon: "calendar" },
  { href: "/play", label: "Gioca", icon: "dice" },
  { href: "/", label: "Home", icon: "home" },
  { href: "/ranking", label: "Classifica", icon: "trophy" },
  { href: "/profile", label: "Profilo", icon: "user" },
];

export type ShellMember = {
  displayName: string;
  role: MemberRole;
  avatarUrl: string | null;
};

export type NavCounts = { games: number; events: number; admin: number };

function initialOf(name: string): string {
  return Array.from(name.trim())[0]?.toUpperCase() ?? "?";
}

function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/" || pathname === "/cronache" || pathname === "/bacheca";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavIcon({ name }: { name: NavIconName }) {
  const common = {
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  switch (name) {
    case "home":
      return (
        <svg {...common}>
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5.5 9.5V20h13V9.5" />
          <path d="M10 20v-6h4v6" />
        </svg>
      );
    case "dice":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="18" height="18" rx="4" />
          <circle cx="8.5" cy="8.5" r="1" fill="currentColor" stroke="none" />
          <circle cx="15.5" cy="8.5" r="1" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
          <circle cx="8.5" cy="15.5" r="1" fill="currentColor" stroke="none" />
          <circle cx="15.5" cy="15.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...common}>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M8 3v4M16 3v4M3 10h18" />
        </svg>
      );
    case "trophy":
      return (
        <svg {...common}>
          <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" />
          <path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3" />
          <path d="M12 14v4M8.5 20h7M10 18h4" />
        </svg>
      );
    case "user":
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4.5 21c0-4.5 3.4-7 7.5-7s7.5 2.5 7.5 7" />
        </svg>
      );
    case "settings":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" />
        </svg>
      );
  }
}

export function AppShell({
  children,
  member,
  counts,
}: {
  children: ReactNode;
  member: ShellMember;
  counts: NavCounts;
}) {
  const pathname = usePathname();
  const { phase, navigate } = useBeerNavigation();
  const initial = initialOf(member.displayName);
  const showAdmin = isAdminRole(member.role);
  const badgeFor = (href: string) =>
    href === "/play"
      ? counts.games
      : href === "/events"
        ? counts.events
        : href === "/admin"
          ? counts.admin
          : 0;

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
            const active = isActivePath(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-item ${active ? "active" : ""}`}
                aria-current={active ? "page" : undefined}
                data-sfx="click"
                data-nav={item.href === "/" ? "home" : item.href.slice(1)}
              >
                <span className="nav-icon">
                  <NavIcon name={item.icon} />
                  {badgeFor(item.href) > 0 ? (
                    <span className="nav-badge" aria-label={`${badgeFor(item.href)} nuove notifiche`}>
                      {badgeFor(item.href)}
                    </span>
                  ) : null}
                </span>
                {item.label}
                
              </Link>
            );
          })}
          {showAdmin ? (
            <Link
              href="/admin"
              className={`nav-item ${isActivePath(pathname, "/admin") ? "active" : ""}`}
              aria-current={isActivePath(pathname, "/admin") ? "page" : undefined}
              data-sfx="click"
            >
              <span className="nav-icon">
                <NavIcon name="settings" />
                {counts.admin > 0 ? (
                  <span className="nav-badge" aria-label={`${counts.admin} revisioni da fare`}>
                    {counts.admin}
                  </span>
                ) : null}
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
          <Link className="signed-in" href="/profile" data-sfx="click">
            {member.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="avatar avatar-gold" src={member.avatarUrl} alt="" width={39} height={39} />
            ) : (
              <span className="avatar avatar-gold">{initial}</span>
            )}
            <span>
              <strong>{member.displayName}</strong>
              <RoleBadge role={member.role} />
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
        <header className="mobile-header">
          <Link className="brand-lockup compact" href="/">
            <Image className="brand-logo" src="/birre-logo.png" alt="" width={32} height={32} />
            <span>Birre Calde</span>
          </Link>
          <div className="mobile-header-actions">
            {showAdmin ? (
              <Link className="header-admin-link" href="/admin" data-sfx="click">
                Gestione
                {counts.admin > 0 ? (
                  <span className="nav-badge" aria-label={`${counts.admin} revisioni da fare`}>
                    {counts.admin}
                  </span>
                ) : null}
              </Link>
            ) : null}
            <Link
              className="avatar avatar-gold"
              href="/profile"
              aria-label="Apri profilo"
              data-sfx="click"
            >
              {member.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="avatar-image" src={member.avatarUrl} alt="" width={34} height={34} />
              ) : (
                initial
              )}
            </Link>
          </div>
        </header>
        <main className="main-content" id="main-content" tabIndex={-1}>
          {children}
        </main>
        <nav className="bottom-nav" aria-label="Navigazione principale">
          {destinations.map((item) => {
            const active = isActivePath(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`bottom-nav-item ${active ? "active" : ""}`}
                aria-current={active ? "page" : undefined}
                data-sfx="click"
                data-nav={item.href === "/" ? "home" : item.href.slice(1)}
                onClick={(event) => navigate(item.href, event)}
              >
                <span className="nav-icon">
                  <NavIcon name={item.icon} />
                  {badgeFor(item.href) > 0 ? (
                    <span className="nav-badge" aria-label={`${badgeFor(item.href)} nuove notifiche`}>
                      {badgeFor(item.href)}
                    </span>
                  ) : null}
                </span>
                <span>{item.label}</span>
                
              </Link>
            );
          })}
        </nav>
        <BeerTransition phase={phase} />
      </div>
    </div>
  );
}

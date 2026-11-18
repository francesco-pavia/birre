import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

export default function AuthLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="auth-page">
      <main className="auth-card">
        <Link className="auth-brand" href="/login" aria-label="Birre Calde">
          <Image className="brand-logo" src="/birre-logo.png" alt="" width={52} height={52} priority />
          <span>
            Birre
            <br />
            Calde
          </span>
        </Link>
        {children}
        <p className="auth-footer">Gruppo privato · accesso su invito</p>
      </main>
    </div>
  );
}

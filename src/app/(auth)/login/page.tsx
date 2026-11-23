import Link from "next/link";

import { normalizeInviteToken } from "@/lib/auth/invite-token";
import { safeNextPath } from "@/lib/auth/safe-next";

import { LoginForm } from "./login-form";

type LoginSearchParams = {
  next?: string;
  invite?: string;
  error?: string;
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<LoginSearchParams>;
}) {
  const params = await searchParams;
  const next = safeNextPath(params.next);
  const invite = normalizeInviteToken(params.invite);

  return (
    <>
      <div className="auth-heading">
        <span className="eyebrow">ACCESSO PRIVATO</span>
        <h1>Bentornato</h1>
        <p>
          {invite
            ? "Hai un invito in attesa. Accedi con la tua email per accettarlo."
            : "Inserisci la tua email: ti invieremo un link per entrare."}
        </p>
      </div>

      {params.error === "link" ? (
        <p className="auth-alert" role="alert">
          Il link non è più valido o è già stato usato. Richiedine uno nuovo.
        </p>
      ) : null}

      <LoginForm next={next} invite={invite} />

      <p className="auth-note">
        <Link className="text-link" href="/privacy">
          Come gestiamo i dati del gruppo
        </Link>
      </p>
    </>
  );
}

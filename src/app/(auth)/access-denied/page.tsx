import Link from "next/link";

import { getIdentity } from "@/lib/auth/identity";

import { signOutAction } from "../actions";

export default async function AccessDeniedPage() {
  const identity = await getIdentity();

  return (
    <>
      <div className="auth-heading">
        <span className="eyebrow">ACCESSO PRIVATO</span>
        <h1>Serve un invito</h1>
        <p>
          Birre Calde è un gruppo privato. Avere un account non basta: serve un invito
          valido di un amministratore.
        </p>
      </div>

      {identity ? (
        <>
          <p className="auth-note">Hai effettuato l&apos;accesso come {identity.email}.</p>
          <form action={signOutAction}>
            <button className="button button-outline full-width" type="submit">
              Esci
            </button>
          </form>
        </>
      ) : (
        <Link className="button button-dark full-width" href="/login">
          Accedi
        </Link>
      )}

      <p className="auth-note">
        Se pensi di dover avere accesso, chiedi un nuovo link a un amministratore del gruppo.
      </p>
    </>
  );
}

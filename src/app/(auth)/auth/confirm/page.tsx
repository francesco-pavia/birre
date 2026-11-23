import Link from "next/link";

import { isEmailOtpType } from "@/lib/auth/email-otp";
import { safeNextPath } from "@/lib/auth/safe-next";

import { confirmEmailLink } from "./actions";

type ConfirmSearchParams = {
  token_hash?: string;
  type?: string;
  next?: string;
};

export default async function ConfirmPage({
  searchParams,
}: {
  searchParams: Promise<ConfirmSearchParams>;
}) {
  const params = await searchParams;
  const tokenHash = typeof params.token_hash === "string" ? params.token_hash : "";
  const type = isEmailOtpType(params.type) ? params.type : "";
  const next = safeNextPath(params.next);
  const isSignup = type === "signup";

  if (!tokenHash || !type) {
    return (
      <>
        <div className="auth-heading">
          <span className="eyebrow">ACCESSO PRIVATO</span>
          <h1>Link non valido</h1>
          <p>Il link non è completo o è già stato usato. Richiedine uno nuovo.</p>
        </div>
        <Link className="button button-dark full-width" href="/login">
          Torna all&apos;accesso
        </Link>
      </>
    );
  }

  return (
    <>
      <div className="auth-heading">
        <span className="eyebrow">ACCESSO PRIVATO</span>
        <h1>{isSignup ? "Conferma la tua email" : "Conferma l'accesso"}</h1>
        <p>
          {isSignup
            ? "Premi il pulsante per confermare l'indirizzo e entrare in Birre Calde. Il link vale una sola volta."
            : "Premi il pulsante per entrare in Birre Calde. Il link vale una sola volta."}
        </p>
      </div>

      <form action={confirmEmailLink} className="auth-form">
        <input type="hidden" name="token_hash" value={tokenHash} />
        <input type="hidden" name="type" value={type} />
        <input type="hidden" name="next" value={next} />
        <button className="button button-dark full-width" type="submit">
          {isSignup ? "Conferma ed entra" : "Entra in Birre Calde"}
        </button>
      </form>

      <p className="auth-note">
        Se non hai richiesto tu l&apos;accesso, chiudi questa pagina senza premere il
        pulsante.
      </p>
    </>
  );
}

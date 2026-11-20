import Link from "next/link";
import { redirect } from "next/navigation";

import { getIdentity, getInvitationPreview } from "@/lib/auth/identity";
import { normalizeInviteToken } from "@/lib/auth/invite-token";

type JoinPageProps = {
  params: Promise<{ token: string }>;
};

export default async function JoinPage({ params }: JoinPageProps) {
  const { token: rawToken } = await params;
  const token = normalizeInviteToken(rawToken);

  if (!token) {
    return <InviteProblem title="Link non valido" message="Questo link non sembra completo. Chiedi un nuovo invito a chi gestisce il gruppo." />;
  }

  const identity = await getIdentity();
  if (identity?.membership?.status === "active") {
    redirect("/");
  }

  const invitation = await getInvitationPreview(token);

  if (!invitation) {
    return <InviteProblem title="Invito non trovato" message="Questo invito non esiste più. Chiedi un nuovo link a chi gestisce il gruppo." />;
  }

  if (invitation.status === "revoked") {
    return <InviteProblem title="Invito revocato" message="Questo invito è stato revocato. Chiedi un nuovo link a chi gestisce il gruppo." />;
  }

  if (invitation.status === "used") {
    return <InviteProblem title="Invito già usato" message="Questo invito personale è già stato utilizzato. Se sei tu, accedi con la tua email." />;
  }

  if (identity) {
    redirect(`/onboarding?invite=${token}`);
  }

  return (
    <>
      <div className="auth-heading">
        <span className="eyebrow">SEI INVITATO</span>
        <h1>Entra nel gruppo</h1>
        <p>
          {invitation.kind === "individual"
            ? "Questo invito è personale. Accedi con l'email a cui è stato inviato."
            : "Questo link è condiviso dal gruppo. Accedi o crea il tuo accesso per entrare."}
        </p>
      </div>

      <div className="auth-steps" aria-label="Come funziona">
        <span>1 · Accedi con la tua email</span>
        <span>2 · Scegli il tuo nome</span>
        <span>3 · Inizia a giocare</span>
      </div>

      <Link className="button button-dark full-width" href={`/login?invite=${token}`}>
        Accedi per accettare
      </Link>

      <p className="auth-note">
        Useremo un link via email al posto della password. L&apos;invito resta valido finché
        chi gestisce il gruppo non lo revoca.
      </p>
    </>
  );
}

function InviteProblem({ title, message }: { title: string; message: string }) {
  return (
    <>
      <div className="auth-heading">
        <span className="eyebrow">INVITO</span>
        <h1>{title}</h1>
        <p>{message}</p>
      </div>
      <Link className="button button-outline full-width" href="/login">
        Vai all&apos;accesso
      </Link>
    </>
  );
}

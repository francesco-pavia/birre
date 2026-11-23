import Link from "next/link";

import { getInvitationPreview, getOnboardingContext } from "@/lib/auth/identity";
import { normalizeInviteToken } from "@/lib/auth/invite-token";

import { signOutAction } from "../actions";
import { OnboardingForm } from "./onboarding-form";

type OnboardingSearchParams = {
  invite?: string;
};

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<OnboardingSearchParams>;
}) {
  const params = await searchParams;
  const token = normalizeInviteToken(params.invite);
  const { identity, creatorEligible } = await getOnboardingContext();

  const invitation = token ? await getInvitationPreview(token) : null;
  const invitationUsable = invitation?.status === "valid";
  const userEmail = identity.email?.trim().toLowerCase() ?? null;
  const emailMatches =
    invitation?.kind !== "individual" || invitation?.email === userEmail;

  if (!creatorEligible && (!invitationUsable || !emailMatches)) {
    return <OnboardingProblem invitationExists={Boolean(invitation)} />;
  }

  const usableInvite = invitationUsable && emailMatches ? token : null;
  const defaultDisplayName = identity.profile?.displayName ?? "";

  return (
    <>
      <div className="auth-heading">
        <span className="eyebrow">{creatorEligible ? "PRIMO ACCESSO" : "ULTIMO PASSO"}</span>
        <h1>{creatorEligible ? "Crea il gruppo" : "Benvenuto"}</h1>
        <p>
          {creatorEligible
            ? "Sei il Mastro Birraio di Birre Calde. Scegli come vuoi apparire agli altri membri: potrai cambiarlo quando vuoi."
            : "Scegli il nome che vedranno gli altri membri. Bastano pochi secondi."}
        </p>
      </div>

      <OnboardingForm
        invite={usableInvite}
        defaultDisplayName={defaultDisplayName}
        isCreator={creatorEligible}
      />

      <form action={signOutAction} className="auth-signout">
        <span>{identity.email}</span>
        <button type="submit" className="text-link">
          Non sei tu? Esci
        </button>
      </form>

      <p className="auth-note">
        <Link className="text-link" href="/privacy">
          Privacy del gruppo
        </Link>
      </p>
    </>
  );
}

function OnboardingProblem({ invitationExists }: { invitationExists: boolean }) {
  return (
    <>
      <div className="auth-heading">
        <span className="eyebrow">ACCESSO</span>
        <h1>{invitationExists ? "Invito non utilizzabile" : "Serve un invito"}</h1>
        <p>
          {invitationExists
            ? "Questo invito è riservato a un'altra email, è già stato usato o è stato revocato. Esci e accedi con l'indirizzo corretto, oppure chiedi un nuovo invito a chi gestisce il gruppo."
            : "La tua email è verificata, ma non fai ancora parte del gruppo. Chiedi un invito a chi gestisce il gruppo e riapri il link che ti invierà."}
        </p>
      </div>

      <form action={signOutAction}>
        <button className="button button-outline full-width" type="submit">
          Esci e usa un&apos;altra email
        </button>
      </form>

      <p className="auth-note">
        <Link className="text-link" href="/login">
          Torna all&apos;accesso
        </Link>
      </p>
      <p className="auth-note">
        <Link className="text-link" href="/privacy">
          Privacy del gruppo
        </Link>
      </p>
    </>
  );
}

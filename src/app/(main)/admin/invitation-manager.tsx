"use client";

import { useActionState, useState } from "react";

import { SectionHeading } from "@/components/ui";
import type { InvitationKind } from "@/lib/supabase/database.types";

import {
  createIndividualInvitation,
  createSharedInvitation,
  revokeInvitation,
  type InvitationState,
  type MutationState,
} from "./actions";

const initialInvitationState: InvitationState = { status: "idle" };
const initialMutationState: MutationState = { status: "idle" };

export type InvitationRow = {
  id: string;
  kind: InvitationKind;
  email: string | null;
  createdAt: string;
  redeemedAt: string | null;
  revokedAt: string | null;
};

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("it-IT", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function invitationStatus(invitation: InvitationRow): string {
  if (invitation.revokedAt) return "Revocato";
  if (invitation.redeemedAt) return "Usato";
  return "Attivo";
}

function CopyField({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="copy-field">
      <input
        value={link}
        readOnly
        aria-label="Link invito"
        onFocus={(event) => event.currentTarget.select()}
      />
      <button className="button button-outline" type="button" onClick={copy}>
        {copied ? "Copiato" : "Copia"}
      </button>
    </div>
  );
}

function RevokeButton({ invitationId }: { invitationId: string }) {
  const [state, formAction, pending] = useActionState(revokeInvitation, initialMutationState);

  return (
    <form action={formAction} className="revoke-form">
      <input type="hidden" name="invitationId" value={invitationId} />
      <button className="text-link danger" type="submit" disabled={pending}>
        {pending ? "Revoco…" : "Revoca"}
      </button>
      {state.status === "error" ? (
        <span className="admin-inline-error">{state.message}</span>
      ) : null}
    </form>
  );
}

export function InvitationManager({ invitations }: { invitations: InvitationRow[] }) {
  const [individualState, individualAction, individualPending] = useActionState(
    createIndividualInvitation,
    initialInvitationState,
  );
  const [sharedState, sharedAction, sharedPending] = useActionState(
    createSharedInvitation,
    initialInvitationState,
  );

  return (
    <section className="panel admin-panel">
      <SectionHeading eyebrow="INVITI" title="Invita nel gruppo" />
      <p className="panel-subtitle">
        Crea un link personale o un link condiviso. Copia il link e invialo tu: nessuna email
        parte automaticamente.
      </p>

      <div className="invite-actions">
        <form action={sharedAction} className="invite-block">
          <h3>Link condiviso</h3>
          <p>Riutilizzabile, senza scadenza. Revocabile in qualsiasi momento.</p>
          <button className="button button-outline full-width" type="submit" disabled={sharedPending}>
            {sharedPending ? "Creo…" : "Crea link condiviso"}
          </button>
          {sharedState.status === "error" ? (
            <p className="auth-alert" role="alert">
              {sharedState.message}
            </p>
          ) : null}
          {sharedState.status === "created" && sharedState.link ? (
            <>
              <CopyField link={sharedState.link} />
              <p className="admin-help">{sharedState.message}</p>
            </>
          ) : null}
        </form>

        <form action={individualAction} className="invite-block">
          <h3>Invito personale</h3>
          <p>Legato a una sola email e utilizzabile una volta. Senza scadenza.</p>
          <label className="field">
            <span>Email della persona</span>
            <input
              name="email"
              type="email"
              inputMode="email"
              autoComplete="off"
              required
              maxLength={254}
              placeholder="amico@email.it"
            />
          </label>
          <button className="button button-dark full-width" type="submit" disabled={individualPending}>
            {individualPending ? "Creo…" : "Crea invito personale"}
          </button>
          {individualState.status === "error" ? (
            <p className="auth-alert" role="alert">
              {individualState.message}
            </p>
          ) : null}
          {individualState.status === "created" && individualState.link ? (
            <>
              <CopyField link={individualState.link} />
              <p className="admin-help">
                Per {individualState.email}. {individualState.message}
              </p>
            </>
          ) : null}
        </form>
      </div>

      <div className="admin-subsection">
        <h3>Inviti recenti</h3>
        {invitations.length === 0 ? (
          <p className="muted">Nessun invito creato finora.</p>
        ) : (
          <ul className="admin-invitation-list">
            {invitations.map((invitation) => (
              <li key={invitation.id}>
                <div className="admin-invitation-copy">
                  <strong>
                    {invitation.kind === "shared" ? "Link condiviso" : invitation.email ?? "Invito personale"}
                  </strong>
                  <small>
                    {formatDate(invitation.createdAt)} · {invitationStatus(invitation)}
                  </small>
                </div>
                {invitation.revokedAt ? null : <RevokeButton invitationId={invitation.id} />}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

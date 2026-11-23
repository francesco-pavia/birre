"use client";

import { useActionState } from "react";

import { ROLE_LABELS } from "@/lib/auth/roles";
import type { MemberRole } from "@/lib/supabase/database.types";
import { ConfirmAction } from "@/components/confirm-action";

import { removeMember, setMemberRole, type MutationState } from "./actions";

const initialMutationState: MutationState = { status: "idle" };

type MemberControlsProps = {
  userId: string;
  role: MemberRole;
  displayName: string;
  canSetRole: boolean;
  canRemove: boolean;
};

export function MemberControls({
  userId,
  role,
  displayName,
  canSetRole,
  canRemove,
}: MemberControlsProps) {
  const [roleState, roleAction, rolePending] = useActionState(
    setMemberRole,
    initialMutationState,
  );

  return (
    <div className="member-controls">
      {canSetRole ? (
        <form action={roleAction} className="role-form">
          <input type="hidden" name="userId" value={userId} />
          <select name="role" defaultValue={role} aria-label={`Ruolo di ${displayName}`}>
            <option value="member">{ROLE_LABELS.member}</option>
            <option value="admin">{ROLE_LABELS.admin}</option>
          </select>
          <button className="button button-outline" type="submit" disabled={rolePending}>
            {rolePending ? "Salvo…" : "Salva"}
          </button>
        </form>
      ) : null}

      {canRemove ? (
        <ConfirmAction
          action={removeMember}
          initial={initialMutationState}
          label="Rimuovi"
          confirmLabel="Rimuovi dal gruppo"
          description={`Rimuovere ${displayName} dal gruppo? Perderà l’accesso alla prossima richiesta.`}
          fields={{ userId }}
        />
      ) : null}

      {roleState.status === "error" ? (
        <span className="admin-inline-error">{roleState.message}</span>
      ) : null}
    </div>
  );
}

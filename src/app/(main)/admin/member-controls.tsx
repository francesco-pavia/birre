"use client";

import { useActionState } from "react";

import { ROLE_LABELS } from "@/lib/auth/roles";
import type { MemberRole } from "@/lib/supabase/database.types";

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
  const [removeState, removeAction, removePending] = useActionState(
    removeMember,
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
        <form
          action={removeAction}
          onSubmit={(event) => {
            if (!window.confirm(`Rimuovere ${displayName} dal gruppo?`)) {
              event.preventDefault();
            }
          }}
        >
          <input type="hidden" name="userId" value={userId} />
          <button className="text-link danger" type="submit" disabled={removePending}>
            {removePending ? "Rimuovo…" : "Rimuovi"}
          </button>
        </form>
      ) : null}

      {roleState.status === "error" ? (
        <span className="admin-inline-error">{roleState.message}</span>
      ) : null}
      {removeState.status === "error" ? (
        <span className="admin-inline-error">{removeState.message}</span>
      ) : null}
    </div>
  );
}

"use client";

import { useActionState } from "react";

import type { AdminRoleRequest } from "@/lib/admin/role-requests";

import { dismissAdminRoleRequest, type MutationState } from "./actions";

const INITIAL: MutationState = { status: "idle" };

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("it-IT", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function RequestRow({ request }: { request: AdminRoleRequest }) {
  const [state, action, pending] = useActionState(dismissAdminRoleRequest, INITIAL);

  return (
    <li>
      <div className="admin-role-request-copy">
        <strong>{request.displayName}</strong>
        <small>{formatDate(request.createdAt)}</small>
        {request.note ? <p>{request.note}</p> : null}
      </div>
      <form action={action}>
        <input type="hidden" name="requesterId" value={request.userId} />
        <button className="text-link" type="submit" disabled={pending}>
          {pending ? "Un momento…" : "Segna come letta"}
        </button>
      </form>
      {state.status === "error" && state.message ? (
        <span className="admin-inline-error" role="alert">
          {state.message}
        </span>
      ) : null}
    </li>
  );
}

export function RoleRequestManager({ requests }: { requests: AdminRoleRequest[] }) {
  if (requests.length === 0) {
    return <p className="panel-subtitle">Nessuna richiesta in attesa.</p>;
  }

  return (
    <ul className="admin-member-list">
      {requests.map((request) => (
        <RequestRow request={request} key={request.userId} />
      ))}
    </ul>
  );
}

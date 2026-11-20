type MaybeError = { message?: string; code?: string } | Error | string | null | undefined;

function readMessage(error: MaybeError): string {
  if (!error) return "";
  if (typeof error === "string") return error;
  return error.message ?? "";
}

/**
 * Translate database and RPC errors into short Italian messages for the UI.
 * The raw error must not be shown to members.
 */
export function messageForDataError(error: MaybeError): string {
  const message = readMessage(error);

  if (message.includes("Invitation email mismatch")) {
    return "Questo invito è riservato a un'altra email. Accedi con l'indirizzo invitato.";
  }
  if (message.includes("Invitation already used")) {
    return "Questo invito personale è già stato utilizzato.";
  }
  if (message.includes("Invitation revoked")) {
    return "Questo invito è stato revocato.";
  }
  if (message.includes("Invitation not found") || message.includes("Invitation required")) {
    return "Serve un invito valido per entrare nel gruppo.";
  }
  if (message.includes("Authentication required")) {
    return "La sessione è scaduta. Accedi di nuovo.";
  }
  if (message.includes("Display name must be between")) {
    return "Il nome visualizzato deve avere tra 1 e 50 caratteri.";
  }
  if (message.includes("Bio must be at most")) {
    return "La bio può avere al massimo 500 caratteri.";
  }
  if (message.includes("Only the Creator can change roles")) {
    return "Solo il Mastro Birraio può modificare i ruoli.";
  }
  if (message.includes("The Creator cannot change their own role")) {
    return "Il Mastro Birraio non può cambiare il proprio ruolo.";
  }
  if (message.includes("Role must be admin or member")) {
    return "Il ruolo può essere solo Salsicciaro Maggiore o Bevitore Semplice.";
  }
  if (message.includes("Only the Creator can remove an Administrator")) {
    return "Solo il Mastro Birraio può rimuovere un Salsicciaro Maggiore.";
  }
  if (message.includes("Cannot remove yourself")) {
    return "Non puoi rimuovere te stesso dal gruppo.";
  }
  if (message.includes("Member not found")) {
    return "Persona non trovata.";
  }
  if (message.includes("Administrator required")) {
    return "Questa operazione è riservata a Mastro Birraio e Salsicciari Maggiori.";
  }
  if (message.includes("Valid email required")) {
    return "Inserisci un indirizzo email valido.";
  }
  if (message.includes("This email already belongs to a member")) {
    return "Questa email appartiene già a un membro del gruppo.";
  }
  if (message.includes("Creator already exists")) {
    return "Il Mastro Birraio è già stato configurato.";
  }
  if (message.includes("User is already a member")) {
    return "Questa persona è già membro del gruppo.";
  }

  return "Operazione non riuscita. Riprova.";
}

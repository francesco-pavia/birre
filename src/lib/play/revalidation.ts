import "server-only";

import { revalidatePath } from "next/cache";

/** Play is split into an overview and its subpages; keep them all fresh. */
export function revalidatePlay() {
  revalidatePath("/play");
  revalidatePath("/play/giornaliera");
  revalidatePath("/play/squadre");
  revalidatePath("/play/partite");
  revalidatePath("/play/crea");
  revalidatePath("/play/pool");
  revalidatePath("/play/birropoly");
  revalidatePath("/play/birrevision");
}

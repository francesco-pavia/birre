import { notFound } from "next/navigation";

import { BirrevisionGame } from "@/components/birrevision/birrevision-game";
import { BirrevisionLobby } from "@/components/birrevision/birrevision-lobby";
import { requireMember } from "@/lib/auth/identity";
import { getBirrevisionState } from "@/lib/birrevision/data";

export default async function BirrevisionMatchPage({
  params,
}: {
  params: Promise<{ gameId: string }>;
}) {
  const { gameId } = await params;
  const [state, member] = await Promise.all([getBirrevisionState(gameId), requireMember()]);
  if (!state) notFound();

  if (state.phase === "lobby") {
    return <BirrevisionLobby state={state} viewerId={member.userId} />;
  }
  return <BirrevisionGame initial={state} viewerId={member.userId} />;
}

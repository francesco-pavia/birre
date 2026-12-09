import { notFound } from "next/navigation";

import { BirropolyGame } from "@/components/birropoly/birropoly-game";
import { BirropolyLobby } from "@/components/birropoly/birropoly-lobby";
import { requireMember } from "@/lib/auth/identity";
import { getBirropolyState } from "@/lib/birropoly/data";

export default async function BirropolyMatchPage({
  params,
}: {
  params: Promise<{ gameId: string }>;
}) {
  const { gameId } = await params;
  const [state, identity] = await Promise.all([getBirropolyState(gameId), requireMember()]);
  if (!state) notFound();

  if (state.gameStatus === "inviting") {
    return <BirropolyLobby state={state} viewerId={identity.userId} />;
  }

  return <BirropolyGame initial={state} />;
}

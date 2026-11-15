import { redirect } from "next/navigation";
import { GrammarLibrary } from "../../../components/grammar/grammar-library";
import { getRequestUser } from "../../../lib/supabase/auth-server";
import { listPublishedGrammar } from "../../../modules/grammar/repository";
import { getProfile } from "../../../modules/profile/repository";
import { cefrLevels, type CefrLevel } from "../../../modules/profile/types";

export const dynamic = "force-dynamic";

/** Grammar library (UC-12). `?level=` filters by CEFR; without it the learner's level is shown when it has lessons. */
export default async function GrammarPage({ searchParams }: { searchParams: Promise<{ level?: string | string[] }> }) {
  const user = await getRequestUser();
  if (!user) redirect("/auth/sign-in?next=/grammar");
  const [cards, profile, params] = await Promise.all([listPublishedGrammar(user.id), getProfile(user.id), searchParams]);
  const levels = cefrLevels.filter((level) => cards.some((card) => card.cefrLevel === level));
  const requested = typeof params.level === "string" ? params.level.toUpperCase() : null;
  const own = profile?.currentLevel ?? null;
  const level: CefrLevel | "ALL" = requested === "ALL" ? "ALL"
    : requested && levels.includes(requested as CefrLevel) ? (requested as CefrLevel)
      : own && levels.includes(own) ? own : "ALL";
  return <GrammarLibrary cards={level === "ALL" ? cards : cards.filter((card) => card.cefrLevel === level)} levels={levels} level={level} total={cards.length} />;
}

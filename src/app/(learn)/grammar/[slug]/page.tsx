import { notFound, redirect } from "next/navigation";
import { GrammarLessonPage } from "../../../../components/grammar/grammar-lesson-page";
import { getRequestUser } from "../../../../lib/supabase/auth-server";
import { getLearnedAt, getPublishedGrammar } from "../../../../modules/grammar/repository";
import { toSnapshot } from "../../../../modules/grammar/types";

export const dynamic = "force-dynamic";

/** One PUBLISHED lesson; drafts, hidden and unknown slugs are 404. */
export default async function GrammarLessonRoute({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await getRequestUser();
  if (!user) redirect(`/auth/sign-in?next=/grammar/${encodeURIComponent(slug)}`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) notFound();
  const item = await getPublishedGrammar(slug);
  if (!item) notFound();
  return <GrammarLessonPage lesson={toSnapshot(item)} learnedAt={await getLearnedAt(user.id, item.itemId)} />;
}

import { notFound } from "next/navigation";
import { GrammarDetailView } from "../../../../components/admin/grammar-view";
import { AdminError } from "../../../../modules/admin/errors";
import { getGrammar } from "../../../../modules/admin/grammar/repository";
import { isUuid } from "../../../../modules/admin/ids";
import { listGeneralTopics } from "../../../../modules/admin/vocabulary/repository";
import { grammarSlugUsage } from "../../../../modules/learning-path/catalog";

export const dynamic = "force-dynamic";

export default async function GrammarPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [loaded, general] = await Promise.all([
    getGrammar(id).catch((error) => {
      if (error instanceof AdminError && error.status === 404) return null;
      throw error;
    }),
    listGeneralTopics(),
  ]);
  if (!loaded) notFound();
  return <GrammarDetailView item={loaded.item} usage={loaded.usage} topics={general.topics} usedBy={grammarSlugUsage()[loaded.item.slug] ?? []} />;
}

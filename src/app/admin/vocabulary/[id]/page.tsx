import { notFound } from "next/navigation";
import { WordDetailView } from "../../../../components/admin/vocabulary-view";
import { AdminError } from "../../../../modules/admin/errors";
import { isUuid } from "../../../../modules/admin/ids";
import { getWord, listGeneralTopics } from "../../../../modules/admin/vocabulary/repository";

export const dynamic = "force-dynamic";

export default async function WordPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [loaded, general] = await Promise.all([
    getWord(id).catch((error) => {
      if (error instanceof AdminError && error.status === 404) return null;
      throw error;
    }),
    listGeneralTopics(),
  ]);
  if (!loaded) notFound();
  return <WordDetailView word={loaded.word} usage={loaded.usage} topics={general.topics} />;
}

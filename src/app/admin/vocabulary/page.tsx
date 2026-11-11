import { VocabularyView } from "../../../components/admin/vocabulary-view";
import { AdminError } from "../../../modules/admin/errors";
import { readVocabularyFilters, type VocabularyFilters } from "../../../modules/admin/vocabulary/filters";
import { listGeneralTopics, listWords } from "../../../modules/admin/vocabulary/repository";

export const dynamic = "force-dynamic";

export default async function AdminVocabularyPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  let filters: VocabularyFilters;
  let invalidFilters = false;
  try {
    filters = readVocabularyFilters(await searchParams);
  } catch (error) {
    if (!(error instanceof AdminError)) throw error;
    filters = readVocabularyFilters({});
    invalidFilters = true;
  }
  const [result, general] = await Promise.all([listWords(filters), listGeneralTopics()]);
  return <VocabularyView result={result} filters={filters} topics={general.topics} invalidFilters={invalidFilters} />;
}

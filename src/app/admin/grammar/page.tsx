import { GrammarView } from "../../../components/admin/grammar-view";
import { AdminError } from "../../../modules/admin/errors";
import { readGrammarFilters, type GrammarFilters } from "../../../modules/admin/grammar/filters";
import { listGrammar } from "../../../modules/admin/grammar/repository";
import { listGeneralTopics } from "../../../modules/admin/vocabulary/repository";
import { grammarSlugUsage } from "../../../modules/learning-path/catalog";

export const dynamic = "force-dynamic";

export default async function AdminGrammarPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  let filters: GrammarFilters;
  let invalidFilters = false;
  try {
    filters = readGrammarFilters(await searchParams);
  } catch (error) {
    if (!(error instanceof AdminError)) throw error;
    filters = readGrammarFilters({});
    invalidFilters = true;
  }
  const [result, general] = await Promise.all([listGrammar(filters), listGeneralTopics()]);
  return <GrammarView result={result} filters={filters} topics={general.topics} usedBy={grammarSlugUsage()} invalidFilters={invalidFilters} />;
}

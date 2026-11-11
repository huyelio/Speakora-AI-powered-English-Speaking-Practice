import { QuestionsView } from "../../../components/admin/questions-view";
import { AdminError } from "../../../modules/admin/errors";
import { readQuestionFilters, type QuestionFilters } from "../../../modules/admin/questions/filters";
import { getQuestionReference, listQuestions } from "../../../modules/admin/questions/repository";

export const dynamic = "force-dynamic";

export default async function AdminQuestionsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  let filters: QuestionFilters;
  let invalidFilters = false;
  try {
    filters = readQuestionFilters(await searchParams);
  } catch (error) {
    if (!(error instanceof AdminError)) throw error;
    filters = readQuestionFilters({});
    invalidFilters = true;
  }
  const reference = await getQuestionReference();
  const result = await listQuestions(filters, reference);
  return <QuestionsView result={result} filters={filters} reference={reference} invalidFilters={invalidFilters} />;
}

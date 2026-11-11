import { TopicsView } from "../../../components/admin/topics-view";
import { AdminError } from "../../../modules/admin/errors";
import { getQuestionReference } from "../../../modules/admin/questions/repository";
import { listTopics } from "../../../modules/admin/topics";
import { filterTopics, readTopicFilters, type TopicFilters } from "../../../modules/admin/topics-input";

export const dynamic = "force-dynamic";

export default async function AdminTopicsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  let filters: TopicFilters;
  let invalidFilters = false;
  try {
    filters = readTopicFilters(await searchParams);
  } catch (error) {
    if (!(error instanceof AdminError)) throw error;
    filters = readTopicFilters({});
    invalidFilters = true;
  }
  const [topics, reference] = await Promise.all([listTopics(), getQuestionReference()]);
  return <TopicsView topics={filterTopics(topics, filters)} total={topics.length} filters={filters} modes={reference.modes} invalidFilters={invalidFilters} />;
}

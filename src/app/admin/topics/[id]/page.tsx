import { notFound } from "next/navigation";
import { TopicDetailView } from "../../../../components/admin/topics-view";
import { isUuid } from "../../../../modules/admin/ids";
import { getQuestionReference } from "../../../../modules/admin/questions/repository";
import { listTopics } from "../../../../modules/admin/topics";

export const dynamic = "force-dynamic";

export default async function TopicPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [topics, reference] = await Promise.all([listTopics(), getQuestionReference()]);
  const topic = topics.find((row) => row.id === id.toLowerCase());
  if (!topic) notFound();
  return <TopicDetailView topic={topic} modes={reference.modes} />;
}

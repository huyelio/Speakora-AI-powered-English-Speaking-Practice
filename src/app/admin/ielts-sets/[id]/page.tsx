import { notFound } from "next/navigation";
import { IeltsSetDetailView } from "../../../../components/admin/ielts-set-view";
import { AdminError } from "../../../../modules/admin/errors";
import { isUuid } from "../../../../modules/admin/ids";
import { getIeltsSet, listIeltsClusters, listIeltsTopics } from "../../../../modules/admin/ielts-sets/repository";

export const dynamic = "force-dynamic";

export default async function IeltsSetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [set, clusters, topics] = await Promise.all([
    getIeltsSet(id).catch((error) => {
      if (error instanceof AdminError && error.status === 404) return null;
      throw error;
    }),
    listIeltsClusters(),
    listIeltsTopics(),
  ]);
  if (!set) notFound();
  return <IeltsSetDetailView set={set} clusters={clusters} topics={topics} />;
}

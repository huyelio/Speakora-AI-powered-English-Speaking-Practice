import { notFound } from "next/navigation";
import { LearnerDetailView } from "../../../../components/admin/learners-view";
import { getAdminPrincipal } from "../../../../modules/admin/auth";
import { AdminError } from "../../../../modules/admin/errors";
import { isUuid } from "../../../../modules/admin/ids";
import { getLearner, listLockHistory } from "../../../../modules/admin/learners";

export const dynamic = "force-dynamic";

export default async function LearnerPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await getAdminPrincipal();
  const { id } = await params;
  if (!admin || !isUuid(id)) notFound();
  const [learner, lockHistory] = await Promise.all([
    getLearner(id).catch((error) => {
      if (error instanceof AdminError && error.status === 404) return null;
      throw error;
    }),
    listLockHistory(id),
  ]);
  if (!learner) notFound();
  return <LearnerDetailView learner={learner} lockHistory={lockHistory} currentAdminId={admin.userId} />;
}

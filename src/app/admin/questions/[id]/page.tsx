import { notFound } from "next/navigation";
import { QuestionDetailView } from "../../../../components/admin/question-detail-view";
import { AdminError } from "../../../../modules/admin/errors";
import { isUuid } from "../../../../modules/admin/ids";
import { getQuestion, getQuestionReference } from "../../../../modules/admin/questions/repository";

export const dynamic = "force-dynamic";

export default async function EditQuestionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [reference, loaded] = await Promise.all([
    getQuestionReference(),
    getQuestion(id).catch((error) => {
      if (error instanceof AdminError && error.status === 404) return null;
      throw error;
    }),
  ]);
  if (!loaded) notFound();
  return <QuestionDetailView question={loaded.question} usage={loaded.usage} reference={reference} />;
}

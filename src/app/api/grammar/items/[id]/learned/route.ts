import { NextResponse } from "next/server";
import { getRequestUser } from "../../../../../../lib/supabase/auth-server";
import { isUuid } from "../../../../../../modules/admin/ids";
import { markLearned } from "../../../../../../modules/grammar/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

/** "Đã học" for a PUBLISHED library lesson. A replay returns the first mark. It never touches the roadmap. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getRequestUser();
    if (!user) return NextResponse.json({ error: "Bạn cần đăng nhập để tiếp tục." }, { status: 401, headers: noStore });
    const { id } = await params;
    const result = isUuid(id) ? await markLearned(user.id, id.toLowerCase()) : null;
    if (!result) return NextResponse.json({ error: "Không tìm thấy bài ngữ pháp." }, { status: 404, headers: noStore });
    return NextResponse.json(result, { headers: noStore });
  } catch (error) {
    console.error("Grammar learned failed", error);
    return NextResponse.json({ error: "Không thể xử lý yêu cầu. Hãy thử lại." }, { status: 500, headers: noStore });
  }
}

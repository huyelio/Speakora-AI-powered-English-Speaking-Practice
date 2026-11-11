import { adminRequest, readJsonBody } from "../../../../modules/admin/http";
import { createTopic, listTopics } from "../../../../modules/admin/topics";
import { filterTopics, readCreateTopic, readTopicFilters } from "../../../../modules/admin/topics-input";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return adminRequest(async () => ({ items: filterTopics(await listTopics(), readTopicFilters(new URL(request.url).searchParams)) }));
}

export function POST(request: Request) {
  return adminRequest(async (admin) => createTopic(admin.userId, readCreateTopic(await readJsonBody(request))), 201);
}

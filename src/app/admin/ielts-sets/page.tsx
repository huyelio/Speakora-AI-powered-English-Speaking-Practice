import { IeltsSetsView } from "../../../components/admin/ielts-set-view";
import { AdminError } from "../../../modules/admin/errors";
import { readIeltsSetFilters, type IeltsSetFilters } from "../../../modules/admin/ielts-sets/filters";
import { listIeltsSets } from "../../../modules/admin/ielts-sets/repository";

export const dynamic = "force-dynamic";

export default async function AdminIeltsSetsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  let filters: IeltsSetFilters;
  let invalidFilters = false;
  try {
    filters = readIeltsSetFilters(await searchParams);
  } catch (error) {
    if (!(error instanceof AdminError)) throw error;
    filters = readIeltsSetFilters({});
    invalidFilters = true;
  }
  return <IeltsSetsView result={await listIeltsSets(filters)} filters={filters} invalidFilters={invalidFilters} />;
}

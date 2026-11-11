import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AdminShell } from "../../components/admin/admin-shell";
import { checkAdmin } from "../../modules/admin/auth";
import "./admin.css";

export const dynamic = "force-dynamic";

/** Outside (learn): no onboarding requirement and no learner shell. Non-admins get a 404, so the area stays hidden. */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const check = await checkAdmin();
  if (check.kind === "anonymous") redirect("/auth/sign-in?next=/admin");
  if (check.kind === "forbidden") notFound();
  return <AdminShell>{children}</AdminShell>;
}

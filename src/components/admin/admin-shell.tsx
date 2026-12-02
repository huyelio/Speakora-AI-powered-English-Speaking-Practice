"use client";

import { BookOpen, BookText, ChevronRight, Cog, LayoutDashboard, Layers, ListChecks, ScrollText, Tags, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useT } from "../../i18n/client";
import { msg } from "../../i18n/translate";
import { adminCrumbs, adminSection, type AdminSection } from "./crumbs";
import { ToastProvider } from "./toast";

type NavEntry = { label: string; icon: LucideIcon } & ({ href: string; section: AdminSection } | { soon: true });

const nav: NavEntry[] = [
  { label: msg("Tổng quan"), icon: LayoutDashboard, href: "/admin", section: "dashboard" },
  { label: msg("Câu hỏi"), icon: ListChecks, href: "/admin/questions", section: "questions" },
  { label: msg("Chủ đề"), icon: Tags, href: "/admin/topics", section: "topics" },
  { label: msg("Từ vựng"), icon: BookOpen, href: "/admin/vocabulary", section: "vocabulary" },
  { label: msg("Ngữ pháp"), icon: BookText, href: "/admin/grammar", section: "grammar" },
  { label: msg("Bộ đề IELTS"), icon: Layers, href: "/admin/ielts-sets", section: "ielts-sets" },
  { label: msg("Job xử lý"), icon: Cog, href: "/admin/jobs", section: "jobs" },
  { label: msg("Người học"), icon: Users, href: "/admin/learners", section: "learners" },
  { label: msg("Nhật ký thao tác"), icon: ScrollText, href: "/admin/audit", section: "audit" },
];

/** `pathname` and `toasts` are only passed by the local preview harness. */
export function AdminShell({ children, pathname, toasts }: { children: ReactNode; pathname?: string; toasts?: { tone: "success" | "error"; message: string }[] }) {
  const t = useT();
  const routerPath = usePathname();
  const path = pathname ?? routerPath ?? "/admin";
  const section = adminSection(path);
  const crumbs = adminCrumbs(path);

  return (
    <ToastProvider initial={toasts}>
      <div className="admin">
        <aside className="admin-sidebar" aria-label={t("Quản trị")}>
          <Link href="/admin" className="admin-brand"><strong>Speakora</strong><span>{t("Quản trị")}</span></Link>
          {nav.map((entry) => {
            const Icon = entry.icon;
            if ("soon" in entry) {
              return (
                <span key={entry.label} className="admin-nav-item" aria-disabled="true" title={t("Sẽ có ở đợt 2")}>
                  <Icon aria-hidden />{t.dynamic(entry.label)}<span className="admin-soon">{t("Sắp có")}</span>
                </span>
              );
            }
            return (
              <Link key={entry.href} href={entry.href} className="admin-nav-item" aria-current={entry.section === section ? "page" : undefined}>
                <Icon aria-hidden />{t.dynamic(entry.label)}
              </Link>
            );
          })}
          <div className="admin-sidebar-foot"><Link href="/dashboard">{t("Về trang học")}</Link></div>
        </aside>
        <div className="admin-content">
          <header className="admin-topbar">
            <nav aria-label={t("Đường dẫn")}>
              <ol className="admin-crumbs">
                {crumbs.map((crumb, index) => (
                  <li key={`${crumb.label}-${index}`}>
                    {index > 0 ? <ChevronRight aria-hidden /> : null}
                    {crumb.href ? <Link href={crumb.href}>{t.dynamic(crumb.label)}</Link> : <span aria-current="page">{t.dynamic(crumb.label)}</span>}
                  </li>
                ))}
              </ol>
            </nav>
          </header>
          <main className="admin-main">{children}</main>
        </div>
      </div>
    </ToastProvider>
  );
}

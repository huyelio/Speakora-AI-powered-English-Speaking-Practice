import type { ReactNode } from "react";

export function EmptyState({ icon, title, hint, children }: { icon: ReactNode; title: string; hint: string; children?: ReactNode }) {
  return (
    <div className="admin-empty">
      <div className="admin-empty-icon" aria-hidden>{icon}</div>
      <h3>{title}</h3>
      <p>{hint}</p>
      {children ? <div className="admin-row">{children}</div> : null}
    </div>
  );
}

function Skel({ width = "100%", height = 14 }: { width?: number | string; height?: number }) {
  return <span className="admin-skel" style={{ width, height }} />;
}

export function PageHeadSkeleton() {
  return (
    <div className="admin-head" aria-hidden>
      <div style={{ display: "grid", gap: 10, width: 320 }}><Skel width={220} height={28} /><Skel width={300} /></div>
      <Skel width={140} height={36} />
    </div>
  );
}

export function TableSkeleton({ rows = 8, columns = 6 }: { rows?: number; columns?: number }) {
  return (
    <div aria-busy="true">
      <PageHeadSkeleton />
      <div className="admin-toolbar" aria-hidden><Skel width={320} height={36} /><Skel width={150} height={36} /><Skel width={150} height={36} /></div>
      <div className="admin-table-wrap" aria-hidden>
        <table className="admin-table">
          <thead><tr>{Array.from({ length: columns }, (_, index) => <th key={index}><Skel width={60} height={10} /></th>)}</tr></thead>
          <tbody>
            {Array.from({ length: rows }, (_, row) => (
              <tr key={row}>{Array.from({ length: columns }, (_, index) => <td key={index}><Skel width={index === 1 ? "90%" : 70} /></td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div aria-busy="true">
      <PageHeadSkeleton />
      <div className="admin-kpis" aria-hidden>
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="admin-card admin-kpi"><Skel width={120} height={12} /><Skel width={80} height={30} /><Skel width={140} height={12} /></div>
        ))}
      </div>
      <div className="admin-dash-grid" aria-hidden>
        <div className="admin-card"><Skel width={200} height={16} /><div style={{ height: 16 }} /><Skel height={200} /></div>
        <div className="admin-card admin-stack">{Array.from({ length: 4 }, (_, index) => <Skel key={index} height={44} />)}</div>
      </div>
    </div>
  );
}

export function FormSkeleton() {
  return (
    <div aria-busy="true">
      <PageHeadSkeleton />
      <div className="admin-card admin-form" aria-hidden>
        <div className="admin-form-grid"><Skel height={56} /><Skel height={56} /><Skel height={56} /></div>
        <Skel height={110} />
        <Skel height={56} />
      </div>
    </div>
  );
}

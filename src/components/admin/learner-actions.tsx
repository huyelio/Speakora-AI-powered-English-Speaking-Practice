"use client";

import { Eye, Lock, LockOpen } from "lucide-react";
import { useState } from "react";
import { useT } from "../../i18n/client";
import { ConfirmDialog } from "./confirm-dialog";
import { RowMenu, type RowMenuItem } from "./row-menu";
import { useAdminAction } from "./use-admin-action";

type Target = { id: string; label: string; locked: boolean; canLock: boolean };

/** Lock asks for a reason; unlock confirms. Admins and yourself cannot be locked (the API refuses too). */
function useLockActions({ id, label }: Target) {
  const t = useT();
  const { busy, run } = useAdminAction();
  const [locking, setLocking] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [reason, setReason] = useState("");
  const lock = async () => {
    if (await run(`/api/admin/learners/${id}/lock`, { reason }, t("Đã khóa tài khoản {0}.", label))) {
      setLocking(false);
      setReason("");
    }
  };
  const unlock = async () => {
    if (await run(`/api/admin/learners/${id}/unlock`, {}, t("Đã mở khóa tài khoản {0}.", label))) setUnlocking(false);
  };
  return { busy, locking, setLocking, unlocking, setUnlocking, reason, setReason, lock, unlock };
}

function LockDialogs({ target, actions }: { target: Target; actions: ReturnType<typeof useLockActions> }) {
  const t = useT();
  return (
    <>
      <ConfirmDialog open={actions.locking} title={t("Khóa tài khoản {0}?", target.label)} confirmLabel={t("Khóa tài khoản")} busy={actions.busy}
        confirmDisabled={actions.reason.trim().length < 3} onConfirm={actions.lock} onCancel={() => actions.setLocking(false)}>
        <p>{t("Người học bị đăng xuất khỏi mọi trang ngay ở lần tải tiếp theo, không đăng nhập lại được và bị ẩn khỏi bảng xếp hạng. Bài đã nộp vẫn được chấm xong. Dữ liệu không bị xóa.")}</p>
        <label>{t("Lý do (người học không thấy, ghi vào nhật ký)")}
          <textarea value={actions.reason} onChange={(event) => actions.setReason(event.target.value)} maxLength={500} placeholder={t("Ví dụ: spam trong hội thoại AI")} />
        </label>
      </ConfirmDialog>
      <ConfirmDialog open={actions.unlocking} tone="primary" title={t("Mở khóa tài khoản {0}?", target.label)} confirmLabel={t("Mở khóa")} busy={actions.busy}
        onConfirm={actions.unlock} onCancel={() => actions.setUnlocking(false)}>
        <p>{t("Người học đăng nhập và học lại được ngay, và xuất hiện lại trên bảng xếp hạng.")}</p>
      </ConfirmDialog>
    </>
  );
}

export function LearnerRowMenu(target: Target) {
  const t = useT();
  const actions = useLockActions(target);
  const items: RowMenuItem[] = [{ label: t("Xem chi tiết"), icon: Eye, href: `/admin/learners/${target.id}` }];
  if (target.locked) items.push({ label: t("Mở khóa"), icon: LockOpen, onSelect: () => actions.setUnlocking(true) });
  else if (target.canLock) items.push({ label: t("Khóa tài khoản"), icon: Lock, tone: "danger", onSelect: () => actions.setLocking(true) });
  return (
    <RowMenu label={t("Thao tác cho {0}", target.label)} items={items}>
      <LockDialogs target={target} actions={actions} />
    </RowMenu>
  );
}

export function LearnerLockControl(target: Target & { reason: string | null }) {
  const t = useT();
  const actions = useLockActions(target);
  return (
    <div className="admin-card admin-row" style={{ justifyContent: "space-between" }}>
      <span>
        {target.locked ? t("Tài khoản đang bị khóa. Lý do: {0}", target.reason ?? "—")
          : target.canLock ? t("Tài khoản đang hoạt động.") : t("Không thể khóa quản trị viên hoặc chính bạn.")}
      </span>
      {target.locked ? (
        <button type="button" className="admin-btn" disabled={actions.busy} onClick={() => actions.setUnlocking(true)}><LockOpen aria-hidden />{t("Mở khóa")}</button>
      ) : target.canLock ? (
        <button type="button" className="admin-btn" data-variant="danger" disabled={actions.busy} onClick={() => actions.setLocking(true)}><Lock aria-hidden />{t("Khóa tài khoản")}</button>
      ) : null}
      <LockDialogs target={target} actions={actions} />
    </div>
  );
}

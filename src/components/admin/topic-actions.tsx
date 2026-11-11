"use client";

import { Eye, EyeOff, History, Pencil } from "lucide-react";
import { useState } from "react";
import { useT } from "../../i18n/client";
import { ConfirmDialog } from "./confirm-dialog";
import { RowMenu } from "./row-menu";
import { useAdminAction } from "./use-admin-action";

function HideTopicDialog({ open, name, busy, onConfirm, onCancel }: { open: boolean; name: string; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
  const t = useT();
  return (
    <ConfirmDialog open={open} title={t("Ẩn chủ đề {0}?", name)} confirmLabel={t("Ẩn chủ đề")} busy={busy} onConfirm={onConfirm} onCancel={onCancel}>
      <p>{t("Chủ đề sẽ biến mất khỏi các trang học và không được dùng cho phiên mới. Người học không luyện lại phát âm hay ôn từ yếu trong chủ đề này được nữa, và tổng số từ đã thuộc sẽ giảm. Kết quả các phiên cũ giữ nguyên. Bạn có thể hiện lại bất cứ lúc nào.")}</p>
    </ConfirmDialog>
  );
}

function useTopicVisibility(id: string, name: string) {
  const t = useT();
  const { busy, run } = useAdminAction();
  const [confirming, setConfirming] = useState(false);
  const show = () => run(`/api/admin/topics/${id}/visibility`, { active: true }, t("Đã hiện chủ đề {0}.", name));
  const hide = async () => {
    if (await run(`/api/admin/topics/${id}/visibility`, { active: false }, t("Đã ẩn chủ đề {0}.", name))) setConfirming(false);
  };
  return { busy, confirming, setConfirming, show, hide };
}

export function TopicRowMenu({ id, name, isActive }: { id: string; name: string; isActive: boolean }) {
  const t = useT();
  const visibility = useTopicVisibility(id, name);
  return (
    <RowMenu label={t("Thao tác cho {0}", name)} items={[
      { label: t("Sửa chủ đề"), icon: Pencil, href: `/admin/topics/${id}` },
      { label: t("Xem lịch sử thay đổi"), icon: History, href: `/admin/audit?entityType=topic&entityId=${id}` },
      isActive
        ? { label: t("Ẩn chủ đề"), icon: EyeOff, tone: "danger", onSelect: () => visibility.setConfirming(true) }
        : { label: t("Hiện chủ đề"), icon: Eye, onSelect: visibility.show },
    ]}>
      <HideTopicDialog open={visibility.confirming} name={name} busy={visibility.busy} onConfirm={visibility.hide} onCancel={() => visibility.setConfirming(false)} />
    </RowMenu>
  );
}

export function TopicVisibilityControl({ id, name, isActive }: { id: string; name: string; isActive: boolean }) {
  const t = useT();
  const visibility = useTopicVisibility(id, name);
  return (
    <div className="admin-card admin-row" style={{ justifyContent: "space-between" }}>
      <span>{isActive ? t("Chủ đề đang hiển thị cho người học.") : t("Chủ đề đang ẩn: người học không thấy và không tạo được phiên mới.")}</span>
      {isActive ? (
        <button type="button" className="admin-btn" data-variant="danger" disabled={visibility.busy} onClick={() => visibility.setConfirming(true)}><EyeOff aria-hidden />{t("Ẩn chủ đề")}</button>
      ) : (
        <button type="button" className="admin-btn" disabled={visibility.busy} onClick={visibility.show}><Eye aria-hidden />{t("Hiện chủ đề")}</button>
      )}
      <HideTopicDialog open={visibility.confirming} name={name} busy={visibility.busy} onConfirm={visibility.hide} onCancel={() => visibility.setConfirming(false)} />
    </div>
  );
}

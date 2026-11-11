import { describe, expect, it } from "vitest";
import { adminCrumbs, adminSection } from "./crumbs";

describe("adminCrumbs", () => {
  it("names the dashboard and leaves the current page unlinked", () => {
    expect(adminCrumbs("/admin")).toEqual([{ label: "Quản trị", href: "/admin" }, { label: "Tổng quan", href: null }]);
  });

  it("links each parent segment", () => {
    expect(adminCrumbs("/admin/questions/import")).toEqual([
      { label: "Quản trị", href: "/admin" },
      { label: "Câu hỏi", href: "/admin/questions" },
      { label: "Nhập CSV", href: null },
    ]);
    expect(adminCrumbs("/admin/questions/6f2d4b9e-1c3a-4d5e-8f70-123456789abc").at(-1)).toEqual({ label: "Chi tiết", href: null });
  });

  it("works under the local preview prefix", () => {
    expect(adminCrumbs("/dev-preview/admin/audit").map((crumb) => crumb.label)).toEqual(["Quản trị", "Nhật ký thao tác"]);
  });
});

describe("adminSection", () => {
  it("maps paths to the sidebar entry", () => {
    expect(adminSection("/admin")).toBe("dashboard");
    expect(adminSection("/admin/questions/new")).toBe("questions");
    expect(adminSection("/admin/audit")).toBe("audit");
    expect(adminSection("/admin/jobs")).toBe("jobs");
    expect(adminSection("/admin/vocabulary/import")).toBe("vocabulary");
    expect(adminSection("/admin/unknown")).toBe("dashboard");
  });

  it("labels child pages by their section", () => {
    expect(adminCrumbs("/admin/topics/new").map((crumb) => crumb.label)).toEqual(["Quản trị", "Chủ đề", "Thêm chủ đề"]);
    expect(adminCrumbs("/admin/vocabulary/import").map((crumb) => crumb.label)).toEqual(["Quản trị", "Từ vựng", "Nhập JSONL"]);
    expect(adminCrumbs("/admin/learners/6f2d4b9e-1c3a-4d5e-8f70-123456789abc").at(-1)?.label).toBe("Chi tiết");
  });
});

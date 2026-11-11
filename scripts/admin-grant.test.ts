import { describe, expect, it, vi } from "vitest";
import { findUserIdByEmail, parseArgs } from "./admin-grant";

describe("parseArgs", () => {
  it("reads a normalised email and the revoke flag", () => {
    expect(parseArgs([" Admin@Example.com "])).toEqual({ email: "admin@example.com", revoke: false });
    expect(parseArgs(["--revoke", "a@b.co"])).toEqual({ email: "a@b.co", revoke: true });
  });

  it("rejects a missing or malformed email", () => {
    expect(parseArgs([])).toBeNull();
    expect(parseArgs(["not-an-email"])).toBeNull();
  });
});

describe("findUserIdByEmail", () => {
  it("pages until the email is found, case-insensitively", async () => {
    const listUsers = vi.fn(async (page: number) => ({
      users: page === 1 ? [{ id: "1", email: "x@y.z" }, { id: "2", email: "q@y.z" }] : [{ id: "3", email: "ADMIN@y.z" }],
    }));
    await expect(findUserIdByEmail("admin@y.z", listUsers, 2)).resolves.toBe("3");
    expect(listUsers).toHaveBeenCalledTimes(2);
  });

  it("stops on a short page when nobody matches", async () => {
    const listUsers = vi.fn(async () => ({ users: [{ id: "1", email: "x@y.z" }] }));
    await expect(findUserIdByEmail("admin@y.z", listUsers, 2)).resolves.toBeNull();
    expect(listUsers).toHaveBeenCalledTimes(1);
  });
});

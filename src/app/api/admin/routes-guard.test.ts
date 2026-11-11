import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { expect, it } from "vitest";

// The server uses the service-role key, so RLS cannot protect admin data: every admin handler
// must authorise through adminRequest (401 without a user, 403 without the ADMIN role).
function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? routeFiles(path) : entry.name === "route.ts" ? [path] : [];
  });
}

it("routes every /api/admin handler through adminRequest", () => {
  const root = join(process.cwd(), "src/app/api/admin");
  const files = routeFiles(root);
  expect(files.length).toBeGreaterThanOrEqual(8);
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    const handlers = [...source.matchAll(/export (?:async )?function (GET|POST|PATCH|PUT|DELETE)\b[\s\S]*?\n}/g)];
    expect(handlers.length, relative(root, file)).toBeGreaterThan(0);
    for (const [handler, method] of handlers) {
      expect(handler, `${relative(root, file)} ${method}`).toMatch(/return adminRequest\(/);
    }
  }
});

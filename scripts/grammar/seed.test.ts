import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { readCreateGrammar } from "../../src/modules/admin/grammar/input";
import { grammarSlugUsage } from "../../src/modules/learning-path/catalog";

const lessons = JSON.parse(readFileSync(resolve(process.cwd(), "scripts/grammar/seed.json"), "utf8")) as (Record<string, unknown> & { slug: string; topicSlug?: string })[];

describe("grammar seed content", () => {
  it("passes the admin form rules as a published lesson", () => {
    for (const { topicSlug, ...lesson } of lessons) {
      void topicSlug;
      expect(() => readCreateGrammar({ ...lesson, status: "PUBLISHED" }), lesson.slug).not.toThrow();
    }
  });

  it("has unique slugs and covers every lesson the roadmap catalog refers to", () => {
    const slugs = lessons.map((lesson) => lesson.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of Object.keys(grammarSlugUsage())) expect(slugs).toContain(slug);
  });
});

import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { expect, it } from "vitest";

const workflow = parse(readFileSync(".github/workflows/ci.yml", "utf8"));

it("checks PRs and main without a second feature branch push run", () => {
  expect(workflow.on).toHaveProperty("pull_request");
  expect(workflow.on.push.branches).toEqual(["main"]);
  expect(workflow.jobs.checks.strategy.matrix.task).toEqual(
    expect.arrayContaining(["static", "tests", "build", "browser"]),
  );
  const setup = parse(readFileSync(".github/actions/setup-js/action.yml", "utf8"));
  expect(setup.runs.steps).toContainEqual(expect.objectContaining({
    run: "pnpm install --frozen-lockfile",
  }));
});

it("limits release writes to a draft after successful tag checks", () => {
  const { release, ...checks } = workflow.jobs;
  expect(workflow.permissions).toEqual({ contents: "read" });
  for (const job of Object.values(checks)) {
    expect(job).not.toHaveProperty("permissions.contents", "write");
  }
  expect(release.if).toBe("github.event_name == 'push' && startsWith(github.ref, 'refs/tags/v')");
  expect(release.needs.sort()).toEqual(Object.keys(checks).sort());
  expect(release.steps.at(-1).run).toMatch(/gh release create .*--verify-tag .*--draft/);
});

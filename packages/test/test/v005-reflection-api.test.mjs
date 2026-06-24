import { test, expect } from "../dist/index.js";

test("test runtime exposes v0.0.5 reflection and correction locators", async ({ aw }) => {
  const context = await aw.newContext({ traceDir: "test-results/agentwright/traces/v005-reflection-api" });
  const run = await context.newRun("reflective-self-correction");

  await run.start("Reflect on failed behavior and correct it");

  const reflection = run.getByReflection("reflection_missing_validation");
  await expect(reflection).toAppear();
  await expect(reflection).toHaveCorrection();
  await expect(reflection).toBeResolved();
  await expect(run.getByCorrection("correction_validation_rerun")).toAppear();
  await expect(run.getByTrajectory("trajectory_reflective")).toHaveFinding("missing_validation");

  const final = run.getByDecision("final_answer");
  await expect(final).toBeCommitable();
  await final.commit();

  await run.finished();
});

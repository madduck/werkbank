import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { api, ignoreStoredLanguage, openTask, signIn } from "./live-account";

// Live spec: no stubs. It deploys its own small process once, because definitions cannot be deleted.
const PASSWORD_FILE = process.env.PROZESSWERK_DEV_PASSWORD_FILE;
const NAME = "Live check: escalation";
const XML = `<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:pw="https://prozesswerk.example/ns">
  <process id="live_escalation" name="${NAME}" isExecutable="true">
    <extensionElements>
      <pw:participants>
        <pw:participant name="jane" person="jane"/>
        <pw:participant name="mary" person="mary"/>
        <pw:participant name="ben" person="ben"/>
      </pw:participants>
      <pw:startRule kind="person" ref="jane"/>
    </extensionElements>
    <startEvent id="start"/>
    <sequenceFlow id="a" sourceRef="start" targetRef="check"/>
    <userTask id="check" name="Check"><extensionElements>
      <pw:actor source="participant" ref="mary"/>
    </extensionElements></userTask>
    <boundaryEvent id="due" attachedToRef="check" cancelActivity="true">
      <extensionElements><pw:escalation>
        <pw:assign source="participant" ref="ben" within="PT1H"/>
      </pw:escalation></extensionElements>
      <timerEventDefinition><timeDuration>PT1M</timeDuration></timerEventDefinition>
    </boundaryEvent>
    <sequenceFlow id="b" sourceRef="check" targetRef="end"/>
    <sequenceFlow id="c" sourceRef="due" targetRef="late"/>
    <endEvent id="end" name="Checked"/>
    <endEvent id="late" name="Not checked"/>
  </process>
</definitions>`;

// A trace would record the typed password, so tracing stays off for this spec.
test.use({ trace: "off", locale: "en-GB" });

test("live: a step goes to someone else after a minute", async ({ page }) => {
  test.skip(
    !PASSWORD_FILE,
    "set PROZESSWERK_DEV_PASSWORD_FILE to run the live spec",
  );
  test.setTimeout(150_000);
  const password = readFileSync(PASSWORD_FILE ?? "", "utf8").trim();
  await ignoreStoredLanguage(page);
  await signIn(page, "jane", password);
  // The same file again returns the version that is there.
  const definition = await page.evaluate(async (xml) => {
    const response = await fetch("/api/v1/definitions", {
      method: "POST",
      headers: {
        "Content-Type": "application/xml",
        "X-Prozesswerk-Request": "1",
        "Idempotency-Key": crypto.randomUUID(),
      },
      body: xml,
    });
    return response.json();
  }, XML);
  const run = await api(page, "POST", "runs", { definition_id: definition.id });
  const steps = page
    .getByRole("region", { name: "Steps" })
    .getByRole("listitem");

  let finished = false;
  try {
    await signIn(page, "mary", password);
    await openTask(page, run.id);
    await expect(page.getByText("Then other people get it.")).toBeVisible();

    // The page follows the change by itself when the time is over.
    await page.goto(`/runs/${run.id}`);
    await expect(steps.first()).toContainText("Waiting on mary");
    await expect(steps.first()).toContainText("given to others", {
      timeout: 90_000,
    });
    await expect(steps.nth(1)).toContainText("Waiting on ben");
    await expect(steps.nth(1)).toContainText("Then the step ends by itself.");

    await signIn(page, "ben", password);
    await openTask(page, run.id);
    await expect(
      page.getByText("You got this because others did not finish it in time."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Submit", exact: true }).click();
    await expect(page.getByText("Submitted.", { exact: true })).toBeVisible();
    finished = true;
    await signIn(page, "admin", password);
    const { mismatches } = await api(page, "GET", `runs/${run.id}/replay`);
    expect(mismatches).toEqual([]);
  } finally {
    if (!finished) {
      await signIn(page, "admin", password);
      await api(page, "POST", `runs/${run.id}/cancel`, {
        reason: "End of the live browser test",
      });
      await api(page, "POST", `runs/${run.id}/archive`);
    }
  }
});

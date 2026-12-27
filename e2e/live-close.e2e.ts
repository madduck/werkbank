import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { api, ignoreStoredLanguage, openTask, signIn } from "./live-account";

// Live spec: no stubs. It deploys its own small process once, because definitions cannot be deleted.
const PASSWORD_FILE = process.env.PROZESSWERK_DEV_PASSWORD_FILE;
const NAME = "Live check: closed vote";
const XML = `<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:pw="https://prozesswerk.example/ns">
  <process id="live_close" name="${NAME}" isExecutable="true">
    <extensionElements>
      <pw:participants>
        <pw:participant name="jane" person="jane"/>
        <pw:participant name="panel"><pw:member person="mary"/><pw:member person="ben"/></pw:participant>
      </pw:participants>
      <pw:startRule kind="person" ref="jane"/>
    </extensionElements>
    <startEvent id="start"/>
    <sequenceFlow id="a" sourceRef="start" targetRef="write"/>
    <userTask id="write" name="Write"><extensionElements><pw:actor source="starter"/></extensionElements></userTask>
    <sequenceFlow id="b" sourceRef="write" targetRef="check"/>
    <userTask id="check" name="Check"><extensionElements>
      <pw:actor source="participant" ref="panel"/><pw:quorum expr="majority"/><pw:note/><pw:close source="starter"/>
    </extensionElements></userTask>
    <sequenceFlow id="c" sourceRef="check" targetRef="checked"/>
    <exclusiveGateway id="checked"/>
    <sequenceFlow id="yes" sourceRef="checked" targetRef="end" pw:outcome="ok"/>
    <sequenceFlow id="no" sourceRef="checked" targetRef="check" pw:outcome="expired"/>
    <endEvent id="end" name="Accepted"/>
  </process>
</definitions>`;

// A trace would record the typed password, so tracing stays off for this spec.
test.use({ trace: "off", locale: "en-GB" });

test("live: a vote closed too early starts again, and the next one ends the run", async ({
  page,
}) => {
  test.skip(
    !PASSWORD_FILE,
    "set PROZESSWERK_DEV_PASSWORD_FILE to run the live spec",
  );
  test.setTimeout(90_000);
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
  const press = (at: Page, name: string) =>
    at.getByRole("button", { name, exact: true }).click();
  const done = (text: string) =>
    expect(page.getByText(text, { exact: true })).toBeVisible();
  const steps = page
    .getByRole("region", { name: "Steps" })
    .getByRole("listitem");

  let finished = false;
  try {
    await openTask(page, run.id);
    await press(page, "Submit");
    await done("Submitted.");

    // Mary abstains. The vote then waits for Jane, who closes it too early.
    await signIn(page, "mary", password);
    await openTask(page, run.id);
    await press(page, "Abstain…");
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/^Reason/).fill("I helped to write it");
    await press(page, "Abstain");
    await done("Abstained");
    await signIn(page, "jane", password);
    const votes = page.getByRole("region", { name: "Votes for you to close" });
    await votes.locator(`a[href="/runs/${run.id}"]`).click();
    await expect(steps.filter({ hasText: "Check" })).toContainText(
      "0 of 2 needed approvals · 1 abstained · 1 not answered yet",
    );
    await expect(page.getByText("mary: I helped to write it")).toBeVisible();
    await press(page, "Close vote…");
    await expect(dialog).toContainText("only 0 of 2 needed approvals");
    await dialog.getByRole("button", { name: "Close vote" }).click();
    await expect(
      page.getByText(
        "Check got too few approvals, so the run went back to Check.",
      ),
    ).toBeVisible();

    // The same people vote again. It stays open although everyone approves.
    for (const name of ["mary", "ben"]) {
      await signIn(page, name, password);
      await openTask(page, run.id);
      await expect(
        page.getByRole("region", { name: "Check got too few approvals" }),
      ).toBeVisible();
      await press(page, "Submit");
      await done("Submitted.");
    }
    await signIn(page, "jane", password);
    await page.goto(`/runs/${run.id}`);
    await press(page, "Close vote…");
    await expect(dialog).toContainText("ends as approved");
    await dialog.getByRole("button", { name: "Close vote" }).click();
    await expect(page.getByText("Completed: Accepted")).toBeVisible();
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

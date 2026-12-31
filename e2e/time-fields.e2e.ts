import { aroundTask, expect, test, type Page } from "./stubbed";

// Times of day in a task form, in the zone of the process (engine ADR-0130). The engine is stubbed.
// The reader is far from that zone, so a conversion would show.
test.use({ timezoneId: "Pacific/Auckland" });

const both = { type: "string", format: "date-time-local", maxLength: 16 };

async function open(page: Page, properties: Record<string, unknown>) {
  const sent: { data: Record<string, unknown> }[] = [];
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    if (path === "/tasks/t1")
      return route.fulfill({
        json: {
          id: "t1",
          run_id: "r1",
          activation_id: "a1",
          step_id: "plan",
          step_name: "Plan",
          action_label: "Send",
          done_label: null,
          status: "waiting",
          deadline_at: null,
          head_seq: 3,
          form: { type: "object", properties },
          time_zone: "Europe/Berlin",
          inputs: [],
          unapproved: null,
          can_block: false,
          can_abstain: false,
          candidates: {},
        },
      });
    if (path === "/tasks/t1/submissions") {
      sent.push(route.request().postDataJSON());
      return route.fulfill({ json: {} });
    }
    const around = aroundTask(path, {
      id: "t1",
      activation_id: "a1",
      step_id: "plan",
      step_name: "Plan",
      status: sent.length ? "submitted" : "waiting",
    });
    if (around) return route.fulfill({ json: around });
    return route.fulfill({ status: 404, json: { type: "about:blank" } });
  });
  await page.goto("/tasks/t1");
  await expect(page.getByRole("button", { name: "Send" })).toBeVisible();
  return sent;
}

test("a time and a date with a time are sent as shown", async ({ page }) => {
  const sent = await open(page, {
    opens: {
      type: "string",
      format: "time-local",
      maxLength: 5,
      title: "Opens",
      default: "09:30",
    },
    meeting: { ...both, title: "Meeting", default: "2028-02-29T14:00" },
  });
  const opens = page.getByLabel("Opens");
  await expect(opens).toHaveValue("09:30");
  await expect(opens).toHaveAccessibleDescription("Time zone: Europe/Berlin");
  const meeting = page.getByRole("group", { name: "Meeting" });
  await expect(meeting).toHaveAccessibleDescription("Time zone: Europe/Berlin");
  await expect(meeting.getByLabel("Date")).toHaveValue("2028-02-29");
  await meeting.getByLabel("Time").fill("15:45");
  await page.getByRole("button", { name: "Send" }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].data).toEqual({
    opens: "09:30",
    meeting: "2028-02-29T15:45",
  });
});

test("a suggested time waits for its date", async ({ page }) => {
  const sent = await open(page, {
    meeting: { ...both, title: "Meeting", "x-pw-default-time": "09:30" },
  });
  const date = page.getByLabel("Date");
  const time = page.getByLabel("Time", { exact: true });
  await expect(date).toHaveValue("");
  await expect(time).toHaveValue("09:30");
  await expect(date).not.toHaveAttribute("required");

  // A time that the person changed is an answer, so the date is missing.
  await time.fill("10:00");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(date).toBeFocused();
  expect(sent).toHaveLength(0);

  await date.fill("2028-02-29");
  await page.getByRole("button", { name: "Send" }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].data).toEqual({ meeting: "2028-02-29T10:00" });
});

test("an untouched suggestion for one part is no answer", async ({ page }) => {
  const sent = await open(page, {
    meeting: { ...both, title: "Meeting", "x-pw-default-time": "09:30" },
  });
  await page.getByRole("button", { name: "Send" }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].data).toEqual({});
});

import { describe, expect, it } from "vitest";
import { closingText, tallyText } from "./tally";

const tally = {
  needed: 3,
  approvals: 3,
  blocks: 0,
  abstentions: 0,
  waiting: 0,
};

describe("tallyText", () => {
  it("leaves out what nobody did", () => {
    expect(tallyText(tally)).toBe("3 of 3 needed approvals");
    expect(tallyText({ ...tally, blocks: 1, abstentions: 2, waiting: 4 })).toBe(
      "3 of 3 needed approvals · 1 blocked · 2 abstained · 4 not answered yet",
    );
  });
});

describe("closingText", () => {
  it("says how the vote would end", () => {
    expect(closingText(tally)).toContain("ends as approved");
    expect(closingText({ ...tally, blocks: 1 })).toContain("ends as blocked");
    expect(closingText({ ...tally, approvals: 2 })).toContain("only 2 of 3");
  });

  it("warns about people who have not answered", () => {
    expect(closingText({ ...tally, waiting: 2 })).toContain("not answered: 2");
  });
});

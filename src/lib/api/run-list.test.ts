import { describe, expect, it } from "vitest";
import type { Page } from "./paging";
import { RunList } from "./run-list.svelte";
import type { RunView } from "./types";

/** An engine with runs a, b, c… in pages of one. Each read waits for `release`. */
function engine(ids: string[]) {
  const waiting: (() => void)[] = [];
  const read = (cursor: string | null) =>
    new Promise<Page<RunView>>((resolve) => {
      const at = cursor ? Number(cursor) : 0;
      waiting.push(() =>
        resolve({
          items: [{ id: ids[at] } as RunView],
          next_cursor: at + 1 < ids.length ? String(at + 1) : null,
        }),
      );
    });
  const release = async () => {
    waiting.shift()?.();
    await new Promise((resolve) => setTimeout(resolve));
  };
  return { read, release };
}

const shown = (list: RunList) => list.runs.map((r) => r.id).join("");

async function twoPages() {
  const { read, release } = engine(["a", "b", "c"]);
  const list = new RunList(read);
  void list.load();
  await release();
  void list.more();
  await release();
  expect(shown(list)).toBe("ab");
  return { list, release };
}

describe("RunList", () => {
  it("reads as many runs again as it shows", async () => {
    const { list, release } = await twoPages();
    void list.load();
    await release();
    expect(shown(list)).toBe("ab");
    await release();
    expect(shown(list)).toBe("ab");
    expect(list.cursor).toBe("2");
  });

  it("adds a page once, however often it is asked for", async () => {
    const { list, release } = await twoPages();
    void list.more();
    void list.more();
    await release();
    await release();
    expect(shown(list)).toBe("abc");
  });

  it("drops a page that was asked for before the list was replaced", async () => {
    const { list, release } = await twoPages();
    void list.more();
    list.clear();
    await release();
    expect(shown(list)).toBe("");
  });
});

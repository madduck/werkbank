import { appendPage, readPages, type Page } from "./paging";
import type { RunView } from "./types";

/** The runs on screen, page by page. A reload reads as many as are shown, so nobody loses their place. */
export class RunList {
  runs = $state<RunView[]>([]);
  cursor = $state<string | null>(null);
  /** Changes when the list is replaced. An answer that belongs to an older list is dropped. */
  #version = 0;

  constructor(
    private read: (cursor: string | null) => Promise<Page<RunView>>,
  ) {}

  async load(): Promise<void> {
    const version = this.#version;
    const page = await readPages(this.read, () => this.runs.length);
    if (version !== this.#version) return;
    this.#version += 1;
    this.runs = page.items;
    this.cursor = page.next_cursor;
  }

  async more(): Promise<void> {
    const { cursor } = this;
    const version = this.#version;
    const page = await this.read(cursor);
    // The second check drops the answer to a second press.
    if (version !== this.#version || cursor !== this.cursor) return;
    this.runs = appendPage(this.runs, page);
    this.cursor = page.next_cursor;
  }

  /** Empties the list, before a different one is loaded. */
  clear(): void {
    this.#version += 1;
    this.runs = [];
    this.cursor = null;
  }
}

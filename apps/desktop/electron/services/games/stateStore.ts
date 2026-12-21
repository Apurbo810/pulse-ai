// apps/desktop/electron/services/games/stateStore.ts

import { promises as fs } from "node:fs";
import path from "node:path";

import type { GamesState } from "../../../src/types/games";
import { emptyState, parseState } from "../../../src/features/games/playTime";

export interface GamesStateStore {
  load(): Promise<GamesState>;
  save(state: GamesState): Promise<void>;
}

export class JsonGamesStore implements GamesStateStore {
  private chain: Promise<void> = Promise.resolve();

  constructor(private readonly file: string) {}

  async load(): Promise<GamesState> {
    try {
      return parseState(JSON.parse(await fs.readFile(this.file, "utf8")));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT" || error instanceof SyntaxError) {
        return emptyState();
      }
      throw error;
    }
  }

  // One write at a time, to a temp file first, so a crash never leaves half a file
  save(state: GamesState): Promise<void> {
    const run = async () => {
      await fs.mkdir(path.dirname(this.file), { recursive: true });
      const temp = `${this.file}.tmp`;
      await fs.writeFile(temp, JSON.stringify(state, null, 2), "utf8");

      for (let attempt = 1; ; attempt += 1) {
        try {
          await fs.rename(temp, this.file);
          return;
        } catch (error) {
          const code = (error as NodeJS.ErrnoException).code;
          if (!["EPERM", "EBUSY", "EACCES"].includes(code ?? "") || attempt >= 4) throw error;
          await new Promise((resolve) => setTimeout(resolve, 40 * attempt));
        }
      }
    };

    this.chain = this.chain.catch(() => undefined).then(run);
    return this.chain;
  }
}
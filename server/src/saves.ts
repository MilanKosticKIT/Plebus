import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SaveInfo } from '../../shared/src/index.ts';
import { SAVE_ID_PATTERN, saveInfo, type SaveData } from './game-server.ts';
import type { SaveStorage } from './save-storage.ts';

export { newSaveId } from './save-storage.ts';

/** Saved games as JSON files in one directory, one file per save. */
export class SaveStore implements SaveStorage {
  private readonly dir: string;

  constructor(dir: string) {
    this.dir = dir;
    mkdirSync(dir, { recursive: true });
  }

  list(): SaveInfo[] {
    const infos: SaveInfo[] = [];
    for (const file of readdirSync(this.dir)) {
      if (!file.endsWith('.json')) continue;
      const id = file.slice(0, -'.json'.length);
      const data = this.read(id);
      if (data) infos.push(saveInfo(id, data));
    }
    return infos.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  }

  /** Returns undefined for unknown ids and files that are not a save of this version. */
  read(id: string): SaveData | undefined {
    if (!SAVE_ID_PATTERN.test(id)) return undefined;
    try {
      const data = JSON.parse(readFileSync(join(this.dir, `${id}.json`), 'utf8')) as SaveData;
      return data.version === 2 ? data : undefined;
    } catch {
      return undefined;
    }
  }

  delete(id: string): void {
    if (!SAVE_ID_PATTERN.test(id)) throw new Error(`Invalid save id: ${id}`);
    rmSync(join(this.dir, `${id}.json`), { force: true });
  }

  write(id: string, data: SaveData): void {
    if (!SAVE_ID_PATTERN.test(id)) throw new Error(`Invalid save id: ${id}`);
    const file = join(this.dir, `${id}.json`);
    writeFileSync(`${file}.tmp`, JSON.stringify(data));
    renameSync(`${file}.tmp`, file);
  }
}

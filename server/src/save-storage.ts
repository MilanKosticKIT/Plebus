import type { SaveInfo } from '../../shared/src/index.ts';
import type { SaveData } from './game-server.ts';

/**
 * Where saves live: a directory on the server (SaveStore), or the iPhone app's documents for its
 * offline server (#108). No file system here, so the lobby runs anywhere.
 */
export interface SaveStorage {
  /** Every save, newest first. */
  list(): SaveInfo[];
  /** Returns undefined for unknown ids and saves that are not of this version. */
  read(id: string): SaveData | undefined;
  write(id: string, data: SaveData): void;
  delete(id: string): void;
}

/** A file-safe id from a save name plus the time, so saves with the same name do not overwrite each other. */
export function newSaveId(name: string, date = new Date()): string {
  const slug = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  const stamp = date.toISOString().replace(/[^0-9]/g, '').slice(0, 14);
  return `${slug || 'save'}-${stamp}`;
}

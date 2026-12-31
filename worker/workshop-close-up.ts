/**
 * What a Workshop item's picture shows of it in use (core `close-up.ts`), read from its file. A
 * sound pack's recordings are read once for each version and what they look like is kept, as that
 * takes the server a moment.
 */
import { closeUpOf, closeUpSounds } from '../src/lib/core/workshop/close-up.ts';
import type { CloseUp, WorkshopCloseUp } from '../src/lib/core/workshop/close-up-kinds.ts';
import type { WorkshopKind } from '../src/lib/core/workshop/workshop.ts';
import { waveOfRecording } from './sound-wave.ts';
import type { ItemRow } from './workshop-item.ts';
import type { Reader } from './workshop-share.ts';
import { fileKey } from './workshop-tables.ts';
import type { Workshop } from './workshop.ts';

/** Only sound packs' are kept. */
export const CLOSE_UP_TABLE = `
	CREATE TABLE IF NOT EXISTS close_up (
		item TEXT PRIMARY KEY,
		version INTEGER NOT NULL,
		shown TEXT NOT NULL
	);
`;

/** `shown` with the look of each recording it names, where it can be read. */
async function withWaves(shown: CloseUp, file: unknown): Promise<CloseUp> {
	if (shown.show !== 'sounds') return shown;
	const recordings = closeUpSounds(file);
	const sounds = [];
	for (const [i, sound] of shown.sounds.entries()) {
		const wave = await waveOfRecording(recordings[i].audio);
		sounds.push(wave ? { ...sound, wave } : sound);
	}
	return { show: 'sounds', sounds };
}

/** The version of an item someone may see a picture of, with the picture if it is kept. */
export interface CloseUpVersion {
	kind: WorkshopKind;
	version: number;
	kept?: WorkshopCloseUp;
}

export function closeUpVersion(
	sql: SqlStorage,
	{ id, kind }: Pick<ItemRow, 'id' | 'kind'>,
	version: number
): CloseUpVersion {
	const [row] = sql.exec<{ shown: string }>(
		'SELECT shown FROM close_up WHERE item = ? AND version = ?',
		id,
		version
	);
	const kept = row && (JSON.parse(row.shown) as WorkshopCloseUp);
	return { kind: kind as WorkshopKind, version, ...(kept ? { kept } : {}) };
}

export function keepCloseUp(
	sql: SqlStorage,
	id: string,
	version: number,
	shown: WorkshopCloseUp
): void {
	sql.exec(
		'INSERT OR REPLACE INTO close_up (item, version, shown) VALUES (?, ?, ?)',
		id,
		version,
		JSON.stringify(shown)
	);
}

/**
 * Undefined when the item isn't there for `reader`, or its version's file is gone. Runs beside
 * the Workshop's object, never in it: there is one for everybody, and it does one thing at a
 * time, so reading a file there keeps every other visitor waiting.
 */
export async function closeUpFor(
	store: Pick<Workshop, 'closeUpVersion' | 'keepCloseUp'>,
	files: R2Bucket,
	id: string,
	version?: number,
	reader?: Reader
): Promise<WorkshopCloseUp | undefined> {
	const found = await store.closeUpVersion(id, version, reader);
	if (!found || found.kept) return found?.kept;
	const stored = await files.get(fileKey(id, found.version));
	if (!stored) return undefined;
	const { file } = (await stored.json()) as { file: unknown };
	const shown = closeUpOf(found.kind, file);
	const answer: WorkshopCloseUp = { closeUp: shown ? await withWaves(shown, file) : null };
	if (found.kind === 'sound-pack') await store.keepCloseUp(id, found.version, answer);
	return answer;
}

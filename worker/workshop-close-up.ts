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
import { fileKey } from './workshop-tables.ts';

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

/** Undefined when the version's file is gone. */
export async function closeUpAt(
	sql: SqlStorage,
	files: R2Bucket,
	{ id, kind }: Pick<ItemRow, 'id' | 'kind'>,
	version: number
): Promise<WorkshopCloseUp | undefined> {
	const [kept] = sql.exec<{ shown: string }>(
		'SELECT shown FROM close_up WHERE item = ? AND version = ?',
		id,
		version
	);
	if (kept) return JSON.parse(kept.shown) as WorkshopCloseUp;
	const stored = await files.get(fileKey(id, version));
	if (!stored) return undefined;
	const { file } = (await stored.json()) as { file: unknown };
	const shown = closeUpOf(kind as WorkshopKind, file);
	const answer: WorkshopCloseUp = { closeUp: shown ? await withWaves(shown, file) : null };
	if (kind === 'sound-pack') {
		sql.exec(
			'INSERT OR REPLACE INTO close_up (item, version, shown) VALUES (?, ?, ?)',
			id,
			version,
			JSON.stringify(answer)
		);
	}
	return answer;
}

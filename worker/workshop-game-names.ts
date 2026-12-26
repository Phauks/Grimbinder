/**
 * The listed games' character names (core `workshop-game-names.ts`), read from each game's
 * newest file once and kept while the object is awake.
 */
import {
	gameFileNames,
	MAX_NAMED_GAMES,
	type WorkshopGameNames
} from '../src/lib/core/workshop/workshop-game-names.ts';
import { fileKey } from './workshop-tables.ts';

/** What each game's version listed: nothing for one with no characters. */
export type NamesRead = Map<string, { version: number; names: ReturnType<typeof gameFileNames> }>;

interface GameRow extends Record<string, SqlStorageValue> {
	id: string;
	name: string;
	version: number;
}

export async function listedGameNames(
	sql: SqlStorage,
	files: R2Bucket,
	read: NamesRead
): Promise<WorkshopGameNames[]> {
	const rows = sql
		.exec<GameRow>(
			`SELECT id, name, version FROM item WHERE kind = 'game' AND listed = 1 AND hidden = 0
				ORDER BY downloads DESC, updated DESC LIMIT ?`,
			MAX_NAMED_GAMES
		)
		.toArray();
	const games: WorkshopGameNames[] = [];
	for (const row of rows) {
		let known = read.get(row.id);
		if (known?.version !== row.version) {
			const stored = await files.get(fileKey(row.id, row.version));
			if (!stored) continue;
			const { file } = (await stored.json()) as { file: unknown };
			known = { version: row.version, names: gameFileNames(file) };
			read.set(row.id, known);
		}
		if (known.names) games.push({ item: row.id, name: row.name, ...known.names });
	}
	return games;
}

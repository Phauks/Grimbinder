/**
 * What the listed converters and connectors say of other makers' games and script sites (core
 * `workshop-outside.ts`), read from each one's newest file once and kept while the object is awake.
 */
import {
	gameOfConverter,
	MAX_OUTSIDE,
	siteOfConnector,
	type OutsideGame,
	type OutsideSite,
	type WorkshopOutside
} from '../src/lib/core/workshop/workshop-outside.ts';
import { FIRST_GAME } from '../src/lib/core/data/games/first-game.ts';
import { movedGame, movedTo } from '../src/lib/core/data/ruleset/moved-games.ts';
import { fileKey } from './workshop-tables.ts';

/** What each item's version said: neither for one that names no game and opens no links. */
export type OutsideRead = Map<string, { version: number; game?: OutsideGame; site?: OutsideSite }>;

interface OutsideRow extends Record<string, SqlStorageValue> {
	id: string;
	kind: string;
	game: string | null;
	version: number;
}

/** A game the Workshop has already says its own name. */
const isOurs = (sql: SqlStorage, game: string): boolean =>
	game === FIRST_GAME.id ||
	!!movedGame(game) ||
	!!movedTo(game) ||
	sql.exec("SELECT 1 FROM item WHERE id = ? AND kind = 'game'", game).toArray().length > 0;

export async function listedOutside(
	sql: SqlStorage,
	files: R2Bucket,
	read: OutsideRead
): Promise<WorkshopOutside> {
	const rows = sql
		.exec<OutsideRow>(
			`SELECT id, kind, game, version FROM item
				WHERE kind IN ('converter', 'connector') AND listed = 1 AND hidden = 0
				ORDER BY downloads DESC, updated DESC LIMIT ?`,
			MAX_OUTSIDE
		)
		.toArray();
	const games = new Map<string, OutsideGame>();
	const sites: OutsideSite[] = [];
	for (const { id, kind, game, version } of rows) {
		let known = read.get(id);
		if (known?.version !== version) {
			const stored = await files.get(fileKey(id, version));
			if (!stored) continue;
			const { file } = (await stored.json()) as { file: unknown };
			known =
				kind === 'converter'
					? { version, game: gameOfConverter(file, game) }
					: { version, site: siteOfConnector(id, file) };
			read.set(id, known);
		}
		if (known.site) sites.push(known.site);
		const named = known.game;
		if (named && !games.has(named.id) && !isOurs(sql, named.id)) games.set(named.id, named);
	}
	return { games: [...games.values()], sites };
}

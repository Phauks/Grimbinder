/** An item's versions, as its page lists them (worker/workshop.ts). */
import type {
	WorkshopKind,
	WorkshopPublishRequest,
	WorkshopVersion
} from '../src/lib/core/workshop/workshop.ts';
import type { WorkshopAccess } from '../src/lib/core/workshop/workshop-share.ts';
import { FIRST_VERSION } from '../src/lib/core/workshop/workshop-version.ts';
import { accessColumns } from './workshop-item.ts';
import type { Details } from './workshop-share.ts';

/** Keeps an item published for the first time, as its first version. */
export function insertItem(
	sql: SqlStorage,
	id: string,
	kind: WorkshopKind,
	details: Details,
	by: { author: string; name: string },
	access: WorkshopAccess,
	now: number
): void {
	sql.exec(
		`INSERT INTO item (id, kind, name, about, game, players, tags, needs, facets, ai,
			languages, pictures, credits, author_name, listed, people_only, author, version, published,
			updated)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id,
		kind,
		...details,
		by.name,
		...accessColumns(access),
		by.author,
		FIRST_VERSION,
		now,
		now
	);
}

/** The number of an item's newest version, a beta or not. */
export const newestOf = (sql: SqlStorage, item: string): number =>
	sql.exec<{ n: number }>('SELECT MAX(version) AS n FROM version WHERE item = ?', item).one().n;

/** Keeps a version just published; a beta holds its `details` until it is released. */
export function addVersion(
	sql: SqlStorage,
	item: string,
	{ notes, checksum }: Pick<WorkshopPublishRequest, 'notes' | 'checksum'>,
	{ version, at, bytes, by }: { version: number; at: number; bytes: number; by: string },
	details: Details | undefined
): void {
	sql.exec(
		`INSERT INTO version (item, version, at, notes, checksum, kept, bytes, by_name, beta, details)
			VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
		item,
		version,
		at,
		notes,
		checksum,
		bytes,
		by,
		details ? 1 : 0,
		details ? JSON.stringify(details) : null
	);
}

/**
 * The item's newest version and who published it, when it isn't `over`, the one a new version is
 * to take the place of (Trevor, 2026-12-27): publishing would hide someone's changes. A device
 * that doesn't know which one it started from (0) is told of other people's alone.
 */
export function newerThan(
	sql: SqlStorage,
	item: string,
	over: number,
	author: string
): { newest: number; by: string } | undefined {
	const [last] = sql.exec<{ version: number; by_name: string }>(
		'SELECT version, by_name FROM version WHERE item = ? ORDER BY version DESC LIMIT 1',
		item
	);
	if (!last || last.version === over) return undefined;
	if (over === 0 && last.by_name === author) return undefined;
	return { newest: last.version, by: last.by_name };
}

/** The newest first; its beta versions too for whoever tests them. */
export function versionsOf(sql: SqlStorage, item: string, tester: boolean): WorkshopVersion[] {
	return sql
		.exec<{
			version: number;
			at: number;
			notes: string;
			kept: number;
			checksum: string | null;
			by_name: string | null;
			beta: number;
		}>(
			`SELECT version, at, notes, kept, checksum, by_name, beta FROM version
				WHERE item = ? AND beta <= ? ORDER BY version DESC`,
			item,
			tester ? 1 : 0
		)
		.toArray()
		.map(({ checksum, by_name, beta, ...v }): WorkshopVersion => ({
			...v,
			kept: v.kept === 1,
			...(beta === 1 ? { beta: true as const } : {}),
			...(by_name === null ? {} : { by: by_name }),
			...(checksum === null ? {} : { checksum })
		}));
}

/** The version whose file `version` names, the newest by default; none when it isn't kept. */
export function keptVersion(
	sql: SqlStorage,
	item: string,
	version: number | undefined,
	tester: boolean
): { version: number; checksum: string; limited: number } | undefined {
	return sql
		.exec<{ version: number; checksum: string; limited: number }>(
			`SELECT version.version, version.checksum, version.beta OR item.people_only AS limited FROM item JOIN version
				ON version.item = item.id AND version.version = COALESCE(?, item.version)
				WHERE item.id = ? AND item.hidden = 0 AND version.kept = 1 AND version.beta <= ?`,
			version ?? null,
			item,
			tester ? 1 : 0
		)
		.toArray()[0];
}

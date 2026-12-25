/** An item's versions, as its page lists them (worker/workshop.ts). */
import type { WorkshopVersion } from '../src/lib/core/workshop/workshop.ts';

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

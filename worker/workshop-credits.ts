/**
 * Who a Workshop item credits (src/lib/core/workshop/item-credits.ts), kept in its row and in the
 * details of a beta that waits, never in a stored file: so a name taken off leaves the page and
 * every version at once.
 */
import {
	foldName,
	withoutPerson,
	type PartCredits
} from '../src/lib/core/workshop/item-credits.ts';
import type { ItemRow } from './workshop-item.ts';
import { detailOf, withDetail, type Details } from './workshop-share.ts';

const read = (stored: string | null): PartCredits[] | undefined =>
	stored === null ? undefined : (JSON.parse(stored) as PartCredits[]);

/** The betas of `id` that keep their own details until they are released. */
const betasOf = (sql: SqlStorage, id: string) =>
	sql
		.exec<{ version: number; details: string }>(
			'SELECT version, details FROM version WHERE item = ? AND beta = 1 AND details IS NOT NULL',
			id
		)
		.toArray()
		.map(({ version, details }) => ({ version, details: JSON.parse(details) as Details }));

/** What goes with a download of one version: a waiting beta's own credits, else the item's. */
export function creditsAt(
	sql: SqlStorage,
	row: ItemRow,
	version: number
): { credits?: PartCredits[] } {
	const beta = betasOf(sql, row.id).find((other) => other.version === version);
	const credits = read(beta ? detailOf(beta.details, 'credits') : row.credits);
	return credits?.length ? { credits } : {};
}

/** Whether a new version credits someone whose name was taken off the item. */
export function creditsTakenOff(row: ItemRow, credits: readonly PartCredits[] = []): boolean {
	const off = new Set(JSON.parse(row.taken_off) as string[]);
	return (
		off.size > 0 && credits.some(({ people }) => people.some((p) => off.has(foldName(p.name))))
	);
}

/** Every credit of an item: its own, and those of the betas that wait. */
export function everyCredit(sql: SqlStorage, row: ItemRow): PartCredits[] {
	const betas = betasOf(sql, row.id).map(({ details }) => detailOf(details, 'credits'));
	return [row.credits, ...betas].flatMap((stored) => read(stored) ?? []);
}

/** Takes `name` off an item and its waiting betas, and keeps it off when `forGood`; false when it isn't there. */
export function takeOff(sql: SqlStorage, id: string, name: string, forGood: boolean): boolean {
	const row = sql.exec<ItemRow>('SELECT * FROM item WHERE id = ?', id).toArray()[0];
	if (!row) return false;
	let there = false;
	const without = (stored: string | null): string | null => {
		const credits = read(stored);
		if (!credits) return stored;
		const left = JSON.stringify(withoutPerson(credits, name));
		there ||= left !== stored;
		return left;
	};
	const credits = without(row.credits);
	const betas = betasOf(sql, row.id).map(({ version, details }) => ({
		version,
		details: withDetail(details, 'credits', without(detailOf(details, 'credits')))
	}));
	if (!there) return false;
	const off = new Set(JSON.parse(row.taken_off) as string[]);
	if (forGood) off.add(foldName(name));
	sql.exec(
		'UPDATE item SET credits = ?, taken_off = ? WHERE id = ?',
		credits,
		JSON.stringify([...off]),
		row.id
	);
	for (const { version, details } of betas) {
		sql.exec(
			'UPDATE version SET details = ? WHERE item = ? AND version = ?',
			JSON.stringify(details),
			row.id,
			version
		);
	}
	return true;
}

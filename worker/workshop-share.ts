/**
 * Who an item in the Workshop object shows to, its beta code and its beta versions
 * (src/lib/core/workshop/workshop-share.ts).
 */
import {
	BETA_CODE_LENGTH,
	BETA_CODE_LETTERS,
	type BetaCode,
	type ShareChange,
	type ShareResult
} from '../src/lib/core/workshop/workshop-share.ts';
import { itemFacets, type WorkshopPublish } from '../src/lib/core/workshop/workshop.ts';
import { listedLanguages } from '../src/lib/core/workshop/languages/item-languages.ts';
import type { AiPart, AiStatement } from '../src/lib/core/workshop/workshop-ai.ts';
import type { WorkshopRole } from '../src/lib/core/workshop/workshop-people.ts';
import { accessColumns, accessOf, type ItemRow } from './workshop-item.ts';
import { addedAs, itemPlace } from './workshop-people.ts';

/** Who asks for an item: their account when signed in, and the beta code they entered for it. */
export interface Reader {
	account?: string;
	code?: string;
	/** An admin, who opens any item's page to look after the Workshop. */
	admin?: boolean;
}

/** What a reader may do with an item. */
export interface Opened {
	role?: WorkshopRole;
	/** They get its beta versions. */
	tester: boolean;
}

/** What `reader`, who is `role` to it, may do with an item; undefined when it isn't theirs to open. */
export function opened(
	sql: SqlStorage,
	row: ItemRow,
	role: WorkshopRole | undefined,
	{ account, code, admin = false }: Reader
): Opened | undefined {
	if (role) return { role, tester: true };
	if (row.hidden === 1) return admin ? { tester: false } : undefined;
	const added = account === undefined ? undefined : addedAs(sql, itemPlace(row.id), account);
	const coded = code !== undefined && row.beta_code === code;
	if (row.people_only === 1 && !added && !coded && !admin) return undefined;
	return { tester: coded || added === 'tester' || added === 'collaborator' };
}

export const betaCodeOf = (row: ItemRow): BetaCode => ({
	...(row.beta_code === null ? {} : { code: row.beta_code }),
	uses: row.code_uses
});

function newCode(): string {
	return [...crypto.getRandomValues(new Uint8Array(BETA_CODE_LENGTH))]
		.map((byte) => BETA_CODE_LETTERS[byte & 31])
		.join('');
}

/** Changes who an item shows to, or makes or turns off its code; an earlier code stops. */
export function share(
	sql: SqlStorage,
	id: string,
	rowOf: (id: string) => ItemRow | undefined,
	change: ShareChange
): ShareResult | undefined {
	const row = rowOf(id);
	if (!row) return undefined;
	if ('access' in change) {
		if (change.access !== 'people' && needsPrivate(JSON.parse(row.needs), rowOf)) {
			return { ok: false, reason: 'needs-private' };
		}
		sql.exec(
			'UPDATE item SET listed = ?, people_only = ? WHERE id = ?',
			...accessColumns(change.access),
			id
		);
	} else {
		const code = change.code === 'new' ? newCode() : null;
		sql.exec('UPDATE item SET beta_code = ?, code_uses = 0 WHERE id = ?', code, id);
	}
	const after = rowOf(id) as ItemRow;
	return { ok: true, access: accessOf(after), betaCode: betaCodeOf(after) };
}

/** Whether any of `needs` shows only to added people, so an item others open can't need it. */
export const needsPrivate = (
	needs: readonly string[],
	rowOf: (id: string) => ItemRow | undefined
): boolean => needs.some((need) => rowOf(need)?.people_only === 1);

/** What publishing sets on an item, from its columns `DETAILS`; a beta keeps it until released. */
export type Details = readonly (string | null)[];
const DETAILS = [
	'name',
	'about',
	'game',
	'players',
	'tags',
	'needs',
	'facets',
	'ai',
	'languages',
	'pictures',
	'credits'
] as const;

/** One of a version's details; null when it has none. */
export const detailOf = (details: Details, name: (typeof DETAILS)[number]): string | null =>
	details[DETAILS.indexOf(name)] ?? null;

/** `details` with `value` as one of them. */
export const withDetail = (
	details: Details,
	name: (typeof DETAILS)[number],
	value: string | null
): Details => DETAILS.map((other, i) => (other === name ? value : (details[i] ?? null)));

/** The details `item` is published with and its `pictures` and `credits`, in the order of `DETAILS`. */
export const detailsOf = (
	item: WorkshopPublish,
	pictures: string | null,
	credits: string | null
): Details => [
	item.name,
	item.about,
	item.game ?? null,
	item.players ? JSON.stringify(item.players) : null,
	JSON.stringify(item.tags),
	JSON.stringify(item.needs),
	JSON.stringify(itemFacets(item.kind, item.file)),
	JSON.stringify({ parts: item.ai } satisfies AiStatement),
	item.languages ? JSON.stringify(listedLanguages(item.languages, item)) : null,
	pictures,
	credits
];

/** An admin's correction of what an item says about AI stays until an admin changes it. */
const ADMINS_AI = `COALESCE(json_extract(ai, '$.admin'), 0)`;

/** Makes `version` the item's version for everyone, with the details it was published with. */
export function setVersion(
	sql: SqlStorage,
	id: string,
	version: number,
	details: Details,
	now: number
): void {
	sql.exec(
		`UPDATE item SET ${DETAILS.map((name) =>
			name === 'ai' ? `ai = CASE WHEN ${ADMINS_AI} THEN ai ELSE ? END` : `${name} = ?`
		).join(', ')}, version = ?, updated = ? WHERE id = ?`,
		...DETAILS.map((_, i) => details[i] ?? null),
		version,
		now,
		id
	);
}

/**
 * Releases a beta version to everyone; false when it is gone, a newer one is out already, or it
 * needs an item kept to added people that this one's readers couldn't open.
 */
export function release(
	sql: SqlStorage,
	row: ItemRow,
	rowOf: (id: string) => ItemRow | undefined,
	version: number,
	now: number
): boolean {
	const beta = sql
		.exec<{ details: string }>(
			`SELECT details FROM version
				WHERE item = ? AND version = ? AND beta = 1 AND kept = 1 AND version > ?`,
			row.id,
			version,
			row.version
		)
		.toArray()[0];
	if (!beta) return false;
	const details = JSON.parse(beta.details) as Details;
	const needs = JSON.parse(detailOf(details, 'needs') ?? '[]') as string[];
	if (row.people_only === 0 && needsPrivate(needs, rowOf)) return false;
	setVersion(sql, row.id, version, details, now);
	sql.exec(
		'UPDATE version SET beta = 0, details = NULL WHERE item = ? AND version = ?',
		row.id,
		version
	);
	return true;
}

/** What an item says about AI from now on; false when an admin's correction stands. */
export function stateAi(sql: SqlStorage, id: string, parts: AiPart[], admin: boolean): boolean {
	const ai: AiStatement = { parts, ...(admin ? { admin } : {}) };
	return (
		sql.exec(
			`UPDATE item SET ai = ?1 WHERE id = ?2 AND (?3 OR NOT ${ADMINS_AI})`,
			JSON.stringify(ai),
			id,
			admin ? 1 : 0
		).rowsWritten > 0
	);
}

/** The newest beta version waiting on each item `account` works on, by item id. */
export function betasOf(sql: SqlStorage, account: string): Record<string, number> {
	return Object.fromEntries(
		sql
			.exec<{ id: string; version: number }>(
				`SELECT item.id, MAX(version.version) AS version FROM item
					JOIN version ON version.item = item.id AND version.version > item.version
					WHERE item.author = ?1 OR EXISTS (SELECT 1 FROM person
						WHERE person.account = ?1 AND person.accepted = 1 AND person.role = 'collaborator'
							AND person.place IN ('item:' || item.id, 'team:' || item.author))
					GROUP BY item.id`,
				account
			)
			.toArray()
			.map(({ id, version }) => [id, version])
	);
}

/** Someone entered an item's beta code; false when it isn't the one. */
export const enterCode = (sql: SqlStorage, id: string, code: string): boolean =>
	sql.exec(
		'UPDATE item SET code_uses = code_uses + 1 WHERE id = ? AND beta_code = ? AND hidden = 0',
		id,
		code
	).rowsWritten > 0;

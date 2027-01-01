/**
 * One account in a nightly copy (copies.ts): its email, username, icon,
 * suspension, the Pro it was given and documents. Never its
 * password, sessions or API keys, so a copy opens nothing and an account put back is signed in
 * to by emailed code. The account's own object writes and reads its files, a few documents at a
 * time, because thousands of saved games would not fit in its memory at once.
 */
import type { AccountUser } from '../../src/lib/core/protocol/account/account-protocol.ts';
import { moderate } from '../account/objects/moderation.ts';
import { readFile, writeFile } from './files.ts';

interface AccountCopy {
	user: Pick<
		AccountUser,
		'id' | 'email' | 'username' | 'icon' | 'createdAt' | 'suspended' | 'given'
	>;
	privacy?: { version: string; acceptedAt: number };
	/** The account's change counter (`sync_counter`). */
	counter: number;
	/** How many files its documents fill. */
	parts: number;
}

interface CopiedDoc extends Record<string, SqlStorageValue> {
	kind: string;
	id: string;
	rev: number;
	updated_at: number;
	/** The document's JSON, as stored. */
	body: string;
}

/** What the copy's index says of an account. */
export interface AccountSummary {
	id: string;
	email: string;
	username: string | null;
	docs: number;
}

/** About how much document text one file holds. */
const PART_BYTES = 4_000_000;

/**
 * Kinds left out: a picture's or sound's document only names a file, which no copy holds.
 */
const NOT_COPIED = ['media'];

/**
 * How far past the copy's own numbers a lost document's revision and the change counter start:
 * devices may have seen newer ones since, and only take a document they have not seen.
 */
const PAST_SEEN = 1000;

const counterOf = (sql: SqlStorage) =>
	sql.exec<{ value: number }>('SELECT value FROM sync_counter WHERE id = 1').one().value;

export async function saveAccount(
	copies: R2Bucket,
	folder: string,
	sql: SqlStorage,
	user: AccountUser,
	privacy: AccountCopy['privacy']
): Promise<AccountSummary> {
	const { id, email, username, icon, createdAt, suspended, given } = user;
	let docs = 0;
	let parts = 0;
	for (let part = docsAfter(sql); part.length; part = docsAfter(sql, part.at(-1))) {
		const copied = part.filter(({ kind }) => !NOT_COPIED.includes(kind));
		docs += copied.length;
		if (copied.length) await writeFile(copies, docsFile(folder, parts++), copied);
	}
	// After the documents, so its counter is past every one of them.
	await writeFile(copies, accountFile(folder), {
		user: {
			id,
			email,
			username,
			icon,
			createdAt,
			...(suspended && { suspended }),
			// A group's license is the group's, and no copy holds groups.
			...(given && !given.group && given.from === undefined && { given })
		},
		...(privacy ? { privacy } : {}),
		counter: counterOf(sql),
		parts
	} satisfies AccountCopy);
	return { id, email, username, docs };
}

const accountFile = (folder: string) => `${folder}/account.json`;
const docsFile = (folder: string, part: number) => `${folder}/${part}.json`;

/** The next documents in order, up to about `PART_BYTES` of them. */
function docsAfter(sql: SqlStorage, after?: CopiedDoc): CopiedDoc[] {
	const part: CopiedDoc[] = [];
	let bytes = 0;
	for (const doc of sql.exec<CopiedDoc>(
		`SELECT kind, id, rev, updated_at, body FROM doc
		 WHERE deleted = 0 AND (kind, id) > (?, ?) ORDER BY kind, id`,
		after?.kind ?? '',
		after?.id ?? ''
	)) {
		part.push(doc);
		bytes += doc.body.length;
		if (bytes >= PART_BYTES) break;
	}
	return part;
}

export const readAccount = (copies: R2Bucket, folder: string) =>
	readFile<AccountCopy>(copies, accountFile(folder));

const readDocs = async (copies: R2Bucket, folder: string, part: number) =>
	(await readFile<CopiedDoc[]>(copies, docsFile(folder, part))) ?? [];

/** Makes the account the copy holds, where there is none; its username is claimed apart. */
export function putBackProfile(sql: SqlStorage, { user, privacy }: AccountCopy): void {
	sql.exec('INSERT OR REPLACE INTO account (id, account_id) VALUES (1, ?)', user.id);
	sql.exec(
		'INSERT INTO profile (id, email, created_at) VALUES (1, ?, ?)',
		user.email,
		user.createdAt
	);
	if (user.icon) sql.exec('INSERT INTO icon (id, character_id) VALUES (1, ?)', user.icon);
	if (user.suspended) moderate(sql, { suspend: user.suspended });
	if (user.given) moderate(sql, { give: user.given });
	if (privacy) {
		sql.exec(
			'INSERT INTO privacy (id, version, accepted_at) VALUES (1, ?, ?)',
			privacy.version,
			privacy.acceptedAt
		);
	}
}

/** Puts back the documents of every part of a copy, as `putBackDocs`; how many. */
export async function putBackParts(
	sql: SqlStorage,
	copies: R2Bucket,
	folder: string,
	copy: AccountCopy,
	replace: boolean
): Promise<number> {
	let count = 0;
	// Broken off halfway, it is safe to run again: what is back already is left alone.
	for (let part = 0; part < copy.parts; part++) {
		const docs = await readDocs(copies, folder, part);
		count += putBackDocs(sql, copy, docs, replace, Date.now());
	}
	return count;
}

/**
 * Puts back those of the copy's `docs` that the account no longer has, or with `replace` every one
 * that differs, each as a new change so its devices sync it. Documents made since stay.
 * Returns how many were put back.
 */
function putBackDocs(
	sql: SqlStorage,
	copy: AccountCopy,
	docs: readonly CopiedDoc[],
	replace: boolean,
	now: number
): number {
	if (counterOf(sql) < copy.counter) {
		sql.exec('UPDATE sync_counter SET value = ? WHERE id = 1', copy.counter + PAST_SEEN);
	}
	let count = 0;
	for (const doc of docs) {
		const current = sql
			.exec<{ rev: number; deleted: number; body: string | null }>(
				'SELECT rev, deleted, body FROM doc WHERE kind = ? AND id = ?',
				doc.kind,
				doc.id
			)
			.toArray()[0];
		if (current && !current.deleted && (!replace || current.body === doc.body)) continue;
		const rev = current ? Math.max(current.rev, doc.rev) + 1 : doc.rev + PAST_SEEN;
		sql.exec(
			`INSERT OR REPLACE INTO doc (kind, id, rev, updated_at, deleted, body)
			 VALUES (?, ?, ?, ?, 0, ?)`,
			doc.kind,
			doc.id,
			rev,
			now,
			doc.body
		);
		sql.exec(
			`INSERT OR REPLACE INTO doc_seq (kind, id, seq) VALUES (?, ?, ?)`,
			doc.kind,
			doc.id,
			counterOf(sql) + 1
		);
		sql.exec('UPDATE sync_counter SET value = value + 1 WHERE id = 1');
		count++;
	}
	return count;
}

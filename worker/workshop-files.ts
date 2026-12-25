/**
 * What an item in the Workshop object keeps in R2: its newest versions' files, and its pictures
 * (src/lib/core/workshop/workshop-pictures.ts), each picture once per item by the SHA-256 of its
 * bytes. A file no longer used is kept 30 days for the nightly copies (worker/copies/workshop.ts).
 */
import { KEPT_FILES } from '../src/lib/core/workshop/workshop.ts';
import {
	type ItemPictures,
	pictureBytes,
	type PictureType
} from '../src/lib/core/workshop/workshop-pictures.ts';
import { retireFiles, type RetiredFile } from './copies/workshop.ts';
import type { ItemRow } from './workshop-item.ts';
import { detailOf } from './workshop-share.ts';
import { fileKey, pictureKey } from './workshop-tables.ts';

/** Where the object keeps its rows and its files. */
export interface Stores {
	storage: DurableObjectStorage;
	files: R2Bucket;
}

/** The kept files of an item's versions, up to version `last` and without version `but`. */
function keptFiles(
	sql: SqlStorage,
	id: string,
	last = Number.MAX_SAFE_INTEGER,
	but = 0
): RetiredFile[] {
	return sql
		.exec<{ version: number; bytes: number }>(
			`SELECT version, bytes FROM version
				WHERE item = ? AND version <= ? AND version <> ? AND kept = 1`,
			id,
			last,
			but
		)
		.toArray()
		.map(({ version, bytes }) => ({ key: fileKey(id, version), bytes }));
}

/**
 * Older versions keep their notes; only the newest few keep their files and tests, and
 * `everyones`, the one everyone gets, does however many betas came after it.
 */
export async function retireOldVersions(
	{ storage, files }: Stores,
	id: string,
	author: string,
	version: number,
	everyones: number,
	now: number
): Promise<void> {
	const { sql } = storage;
	const last = version - KEPT_FILES;
	const old = keptFiles(sql, id, last, everyones);
	if (!old.length) return;
	await retireFiles(storage, files, author, old, now);
	sql.exec(
		`UPDATE version SET kept = 0, bytes = 0, checksum = NULL
			WHERE item = ? AND version <= ? AND version <> ?`,
		id,
		last,
		everyones
	);
}

/** Takes an item's own rows out, retiring everything it kept, as it is taken down. */
export async function dropItem(
	{ storage, files }: Stores,
	id: string,
	author: string,
	now: number
): Promise<void> {
	const { sql } = storage;
	const pictures = [...heldPictures(sql, id)].map(([hash, bytes]) => ({
		key: pictureKey(id, hash),
		bytes
	}));
	await retireFiles(storage, files, author, [...keptFiles(sql, id), ...pictures], now);
	sql.exec('DELETE FROM item WHERE id = ?', id);
	for (const table of ['version', 'picture', 'favourite', 'lately', 'review']) {
		sql.exec(`DELETE FROM ${table} WHERE item = ?`, id);
	}
}

interface NewPicture {
	type: PictureType;
	bytes: Uint8Array<ArrayBuffer>;
}

/** What a publish says of its pictures: each by its hash, and the ones it brings. */
export interface SentPictures {
	/** Undefined when it says nothing of them, so the item keeps those it has. */
	names?: ItemPictures;
	added: Map<string, NewPicture>;
}

/** Reads the pictures sent with a publish; undefined when one isn't a picture. */
export async function readSent(sent: ItemPictures | undefined): Promise<SentPictures | undefined> {
	const added = new Map<string, NewPicture>();
	if (!sent) return { added };
	const nameOf = async (picture: string): Promise<string | undefined> => {
		if (!picture.startsWith('data:')) return picture;
		const read = pictureBytes(picture);
		if (!read) return undefined;
		const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', read.bytes));
		const hash = [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
		added.set(hash, read);
		return hash;
	};
	const logo = sent.logo === undefined ? undefined : await nameOf(sent.logo);
	const pictures: string[] = [];
	for (const picture of sent.pictures) {
		const hash = await nameOf(picture);
		if (!hash) return undefined;
		if (!pictures.includes(hash)) pictures.push(hash);
	}
	if (sent.logo !== undefined && !logo) return undefined;
	return { names: { ...(logo ? { logo } : {}), pictures }, added };
}

/** Every picture `names` shows. */
const shownBy = ({ logo, pictures }: ItemPictures): string[] => [
	...(logo ? [logo] : []),
	...pictures
];

/** The pictures an item keeps, with their sizes. */
function heldPictures(sql: SqlStorage, id: string): Map<string, number> {
	return new Map(
		sql
			.exec<{ hash: string; bytes: number }>('SELECT hash, bytes FROM picture WHERE item = ?', id)
			.toArray()
			.map(({ hash, bytes }) => [hash, bytes])
	);
}

/** The bytes `sent` adds to an item; undefined when it names a picture the item doesn't have. */
export function bytesAdded(
	sql: SqlStorage,
	id: string | undefined,
	{ names, added }: SentPictures
): number | undefined {
	const held = id === undefined ? new Map<string, number>() : heldPictures(sql, id);
	if (names && shownBy(names).some((hash) => !held.has(hash) && !added.has(hash))) return undefined;
	return [...added]
		.filter(([hash]) => !held.has(hash))
		.reduce((sum, [, { bytes }]) => sum + bytes.length, 0);
}

/** Keeps the pictures a publish brought, each once. */
export async function keepPictures(
	{ storage: { sql }, files }: Stores,
	id: string,
	{ added }: SentPictures
): Promise<void> {
	for (const [hash, { type, bytes }] of added) {
		const key = pictureKey(id, hash);
		const { rowsWritten } = sql.exec(
			'INSERT OR IGNORE INTO picture (item, hash, type, bytes) VALUES (?, ?, ?, ?)',
			id,
			hash,
			type,
			bytes.length
		);
		if (!rowsWritten) continue;
		// One the item stopped using lately may still be there, waiting to be deleted.
		sql.exec('DELETE FROM retired_file WHERE key = ?', key);
		await files.put(key, bytes);
	}
}

/** Lets go of the pictures neither the item nor a beta waiting for its release shows. */
export async function retirePictures(
	{ storage, files }: Stores,
	row: ItemRow,
	now: number
): Promise<void> {
	const { sql } = storage;
	const betas = sql
		.exec<{ details: string }>(
			'SELECT details FROM version WHERE item = ? AND beta = 1 AND version > ?',
			row.id,
			row.version
		)
		.toArray()
		.map(({ details }) => detailOf(JSON.parse(details), 'pictures'));
	const used = new Set(
		[row.pictures, ...betas].flatMap((names) =>
			names ? shownBy(JSON.parse(names) as ItemPictures) : []
		)
	);
	const unused = [...heldPictures(sql, row.id)].filter(([hash]) => !used.has(hash));
	if (!unused.length) return;
	const retired = unused.map(([hash, bytes]) => ({ key: pictureKey(row.id, hash), bytes }));
	for (const [hash] of unused) {
		sql.exec('DELETE FROM picture WHERE item = ? AND hash = ?', row.id, hash);
	}
	await retireFiles(storage, files, row.author, retired, now);
}

/** One picture as it is served. */
export interface ServedPicture {
	type: string;
	bytes: ArrayBuffer;
	/** Anyone may open its item, so a browser may keep it a while. */
	open: boolean;
}

export async function readPicture(
	{ storage: { sql }, files }: Stores,
	row: ItemRow,
	hash: string
): Promise<ServedPicture | undefined> {
	const found = sql
		.exec<{ type: string }>('SELECT type FROM picture WHERE item = ? AND hash = ?', row.id, hash)
		.toArray()[0];
	const stored = found && (await files.get(pictureKey(row.id, hash)));
	return stored
		? {
				type: found.type,
				bytes: await stored.arrayBuffer(),
				open: row.people_only === 0 && row.hidden === 0
			}
		: undefined;
}

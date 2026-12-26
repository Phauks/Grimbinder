/**
 * An account's pictures and sounds (Trevor, 2026-12-22: "Everything incl. images now"), too big
 * for its documents: art packs, sound packs and pictures. The bytes are in R2 under the
 * account's id and their own SHA-256, so the same file is kept once and never changes; this
 * keeps the list of them, their total under the account's cap, and takes away what no document
 * names any more. A `media` document names its file in `file` (features/library/media-item.ts).
 *
 * The pictures of exported Tabletop Simulator tables are kept here too, apart under a random
 * folder, as anyone with their link may see them (core/tabletop-simulator/pictures.ts). They
 * count towards the same room, and stay until the account deletes them or itself.
 */
import { sha256Hex } from '../../../src/lib/core/codes/hash.ts';
import { tablePicturePath } from '../../../src/lib/core/tabletop-simulator/pictures.ts';
import {
	MAX_FILE_BYTES,
	type FileRefusal
} from '../../../src/lib/core/protocol/account/account-files.ts';

/** A file is uploaded before the document that names it: one nobody named by then goes. */
const UNNAMED_MS = 24 * 60 * 60_000;
/** One uploaded this lately may be about to be named again. */
const JUST_NOW_MS = 60_000;
/** Where a table's pictures are in the bucket. */
export const tablePictureKey = (folder: string, hash: string): string => `table/${folder}/${hash}`;
/** Keys R2 deletes in one call. */
const DELETE_AT_ONCE = 1000;

export class AccountFiles {
	private readonly sql: SqlStorage;
	private readonly bucket: R2Bucket | undefined;
	private readonly accountId: () => string;

	constructor(sql: SqlStorage, bucket: R2Bucket | undefined, accountId: () => string) {
		this.sql = sql;
		this.bucket = bucket;
		this.accountId = accountId;
	}

	createTable(): void {
		this.sql.exec(`
			CREATE TABLE IF NOT EXISTS file (
				hash TEXT PRIMARY KEY,
				bytes INTEGER NOT NULL,
				at INTEGER NOT NULL
			);
			CREATE TABLE IF NOT EXISTS table_picture (
				hash TEXT PRIMARY KEY,
				bytes INTEGER NOT NULL
			);
			CREATE TABLE IF NOT EXISTS table_folder (
				id INTEGER PRIMARY KEY CHECK (id = 1),
				name TEXT NOT NULL
			);
			-- Folders deleted for their owner that may still hold pictures.
			CREATE TABLE IF NOT EXISTS table_folder_gone (name TEXT PRIMARY KEY);
		`);
	}

	private key(hash: string): string {
		return `${this.accountId()}/${hash}`;
	}

	private has(hash: string): boolean {
		return this.sql.exec('SELECT 1 FROM file WHERE hash = ?', hash).toArray().length > 0;
	}

	/** The bytes of every file kept, table pictures included. */
	used(): number {
		return this.sql
			.exec<{ used: number }>(
				`SELECT COALESCE(SUM(bytes), 0) AS used FROM
				   (SELECT bytes FROM file UNION ALL SELECT bytes FROM table_picture)`
			)
			.one().used;
	}

	/**
	 * Keeps a file, unless the account then holds more than `room` bytes (storage-room.ts); one
	 * already kept only has its time renewed. An account over its room, after its paid plan ended,
	 * keeps what it has.
	 */
	async put(
		hash: string,
		data: ArrayBuffer,
		now: number,
		room: number
	): Promise<FileRefusal | undefined> {
		if (!this.bucket) return 'unavailable';
		if (data.byteLength > MAX_FILE_BYTES) return 'too-large';
		if ((await sha256Hex(new Uint8Array(data))) !== hash) return 'wrong-hash';
		if (this.has(hash)) {
			this.sql.exec('UPDATE file SET at = ? WHERE hash = ?', now, hash);
			return undefined;
		}
		await this.dropUnnamed(now);
		if (this.used() + data.byteLength > room) return 'full';
		// Counted before it is stored, so two uploads at once can't pass the cap together.
		this.sql.exec(
			'INSERT OR REPLACE INTO file (hash, bytes, at) VALUES (?, ?, ?)',
			hash,
			data.byteLength,
			now
		);
		try {
			await this.bucket.put(this.key(hash), data);
		} catch (e) {
			this.sql.exec('DELETE FROM file WHERE hash = ?', hash);
			throw e;
		}
		return undefined;
	}

	async get(hash: string): Promise<ArrayBuffer | undefined> {
		if (!this.bucket || !this.has(hash)) return undefined;
		return (await this.bucket.get(this.key(hash)))?.arrayBuffer();
	}

	list(): string[] {
		return this.sql
			.exec<{ hash: string }>('SELECT hash FROM file ORDER BY at')
			.toArray()
			.map((row) => row.hash);
	}

	/** Deletes the file a document named before it changed, once no other document names it. */
	async dropIfUnnamed(hash: string, now: number): Promise<void> {
		await this.drop(
			this.unnamed().filter((file) => file.hash === hash && file.at < now - JUST_NOW_MS)
		);
	}

	private async dropUnnamed(now: number): Promise<void> {
		await this.drop(this.unnamed().filter((file) => file.at < now - UNNAMED_MS));
	}

	private unnamed(): { hash: string; at: number }[] {
		return this.sql
			.exec<{ hash: string; at: number }>(
				`SELECT hash, at FROM file WHERE hash NOT IN (
					SELECT json_extract(body, '$.file') FROM doc
					WHERE kind = 'media' AND deleted = 0 AND json_extract(body, '$.file') IS NOT NULL
				)`
			)
			.toArray();
	}

	private async drop(files: readonly { hash: string }[]): Promise<void> {
		if (!this.bucket) return;
		for (let i = 0; i < files.length; i += DELETE_AT_ONCE) {
			const some = files.slice(i, i + DELETE_AT_ONCE);
			await this.bucket.delete(some.map((file) => this.key(file.hash)));
			for (const { hash } of some) this.sql.exec('DELETE FROM file WHERE hash = ?', hash);
		}
	}

	/** The random folder of its table pictures, so their links never say whose they are. */
	private folder(): string | undefined {
		return this.sql
			.exec<{ name: string }>('SELECT name FROM table_folder WHERE id = 1')
			.toArray()[0]?.name;
	}

	/**
	 * Keeps a table's picture, and says which folder it is in. One already kept is stored once,
	 * however many tables show it.
	 */
	async putTablePicture(
		hash: string,
		data: ArrayBuffer,
		room: number
	): Promise<{ folder: string } | { refused: FileRefusal }> {
		if (!this.bucket) return { refused: 'unavailable' };
		if ((await sha256Hex(new Uint8Array(data))) !== hash) return { refused: 'wrong-hash' };
		this.sql.exec(
			'INSERT OR IGNORE INTO table_folder (id, name) VALUES (1, ?)',
			crypto.randomUUID().replaceAll('-', '')
		);
		const folder = this.folder()!;
		const kept = this.sql.exec('SELECT 1 FROM table_picture WHERE hash = ?', hash).toArray();
		if (kept.length) return { folder };
		if (this.used() + data.byteLength > room) return { refused: 'full' };
		this.sql.exec(
			'INSERT OR REPLACE INTO table_picture (hash, bytes) VALUES (?, ?)',
			hash,
			data.byteLength
		);
		try {
			// Whose it is, for an admin who must act on a picture and has only its link. No route
			// answers with it.
			await this.bucket.put(tablePictureKey(folder, hash), data, {
				customMetadata: { account: this.accountId() }
			});
		} catch (e) {
			if (this.folder() === folder) {
				this.sql.exec('DELETE FROM table_picture WHERE hash = ?', hash);
			}
			throw e;
		}
		if (this.folder() !== folder) {
			// All of them were deleted meanwhile, and this one came too late to go with them.
			await this.bucket.delete(tablePictureKey(folder, hash));
			return { refused: 'unavailable' };
		}
		return { folder };
	}

	/** Where each table picture is served from, as a path on this site. */
	tablePictures(): string[] {
		const folder = this.folder();
		if (!folder) return [];
		return this.sql
			.exec<{ hash: string }>('SELECT hash FROM table_picture ORDER BY rowid')
			.toArray()
			.map(({ hash }) => tablePicturePath(folder, hash));
	}

	/**
	 * Deletes every table picture: tables downloaded before then may show blank cards. The folder
	 * goes first, so an upload still on its way finds it gone, and no later one revives old links.
	 */
	async clearTablePictures(): Promise<void> {
		this.sql.exec('INSERT OR IGNORE INTO table_folder_gone SELECT name FROM table_folder');
		this.sql.exec('DELETE FROM table_folder');
		this.sql.exec('DELETE FROM table_picture');
		const gone = this.sql.exec<{ name: string }>('SELECT name FROM table_folder_gone').toArray();
		for (const { name } of gone) {
			await this.empty(tablePictureKey(name, ''));
			this.sql.exec('DELETE FROM table_folder_gone WHERE name = ?', name);
		}
	}

	private async empty(prefix: string): Promise<void> {
		if (!this.bucket) return;
		for (;;) {
			const { objects } = await this.bucket.list({ prefix });
			if (objects.length === 0) break;
			await this.bucket.delete(objects.map((object) => object.key));
		}
	}

	/** Deletes everything stored under the account, listed or not. */
	async clear(): Promise<void> {
		if (!this.bucket) return;
		await this.clearTablePictures();
		await this.empty(this.key(''));
		this.sql.exec('DELETE FROM file');
	}
}

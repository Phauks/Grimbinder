/**
 * An account's pictures and sounds (Trevor, 2026-12-22: "Everything incl. images now"), too big
 * for its documents: art packs, sound packs and pictures. The bytes are in R2 under the
 * account's id and their own SHA-256, so the same file is kept once and never changes; this
 * keeps the list of them, their total under the account's cap, and takes away what no document
 * names any more. A `media` document names its file in `file` (features/library/media-item.ts).
 */
import { sha256Hex } from '../../../src/lib/core/codes/hash.ts';
import {
	MAX_FILE_BYTES,
	type FileRefusal
} from '../../../src/lib/core/protocol/account/account-files.ts';

/** A file is uploaded before the document that names it: one nobody named by then goes. */
const UNNAMED_MS = 24 * 60 * 60_000;
/** One uploaded this lately may be about to be named again. */
const JUST_NOW_MS = 60_000;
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
		`);
	}

	private key(hash: string): string {
		return `${this.accountId()}/${hash}`;
	}

	private has(hash: string): boolean {
		return this.sql.exec('SELECT 1 FROM file WHERE hash = ?', hash).toArray().length > 0;
	}

	/** The bytes of every file kept. */
	used(): number {
		return this.sql.exec<{ used: number }>('SELECT COALESCE(SUM(bytes), 0) AS used FROM file').one()
			.used;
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

	/** Deletes everything stored under the account, listed or not. */
	async clear(): Promise<void> {
		if (!this.bucket) return;
		for (;;) {
			const { objects } = await this.bucket.list({ prefix: this.key('') });
			if (objects.length === 0) break;
			await this.bucket.delete(objects.map((object) => object.key));
		}
		this.sql.exec('DELETE FROM file');
	}
}

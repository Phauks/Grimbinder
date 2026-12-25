/** An account's synced documents as its database keeps them. */
import {
	mergeFeedback,
	parseSavedFeedback,
	savedFeedback
} from '../../../src/lib/core/feedback/index.ts';
import {
	MAX_SYNC_BYTES,
	type DocKind,
	type ProfileDoc,
	type SyncRequest,
	type SyncResponse
} from '../../../src/lib/core/protocol/account/account-protocol.ts';

/** Names one document. */
export type DocKey = { kind: string; id: string };

export interface DocRow extends Record<string, SqlStorageValue> {
	kind: string;
	id: string;
	rev: number;
	updated_at: number;
	deleted: number;
	body: string | null;
}

export function toDoc(row: DocRow): ProfileDoc {
	return {
		id: row.id,
		kind: row.kind as DocKind,
		rev: row.rev,
		updatedAt: row.updated_at,
		deleted: row.deleted === 1,
		...(row.body === null ? {} : { body: JSON.parse(row.body) as unknown })
	};
}

/**
 * The documents of the kinds asked for that changed after `since`, oldest first, up to about
 * MAX_SYNC_BYTES of them, and where to go on from.
 */
export function changedDocs(
	sql: SqlStorage,
	request: SyncRequest
): Pick<SyncResponse, 'changes' | 'cursor' | 'more'> {
	const changes: ProfileDoc[] = [];
	let cursor = request.since;
	let more = false;
	if (request.kinds.length > 0) {
		const rows = sql.exec<DocRow & { seq: number }>(
			`SELECT d.kind, d.id, d.rev, d.updated_at, d.deleted, d.body, s.seq
			FROM doc_seq s JOIN doc d ON d.kind = s.kind AND d.id = s.id
			WHERE s.seq > ? AND s.kind IN (${request.kinds.map(() => '?').join(', ')})
			ORDER BY s.seq`,
			request.since,
			...request.kinds
		);
		let bytes = 0;
		for (const row of rows) {
			bytes += (row.body?.length ?? 0) + 200;
			// Always at least one, so a single large document still gets through.
			if (changes.length > 0 && bytes > MAX_SYNC_BYTES) {
				more = true;
				break;
			}
			changes.push(toDoc(row));
			cursor = row.seq;
		}
	}
	if (!more) {
		// Nothing further of these kinds: the device can start from the newest value.
		cursor = Math.max(
			cursor,
			sql.exec<{ value: number }>('SELECT value FROM sync_counter WHERE id = 1').one().value
		);
	}
	return { changes, cursor, more };
}

/**
 * The documents after `after`, up to about MAX_SYNC_BYTES of them, for "Download my data":
 * their JSON, and the last one's key to go on from. Undefined once all have been read.
 */
export function exportedDocs(
	sql: SqlStorage,
	after?: DocKey
): { json: string; last: DocKey } | undefined {
	const rows = sql.exec<DocRow>(
		`SELECT kind, id, rev, updated_at, deleted, body FROM doc
		 WHERE deleted = 0 AND (kind, id) > (?, ?) ORDER BY kind, id`,
		after?.kind ?? '',
		after?.id ?? ''
	);
	const docs: ProfileDoc[] = [];
	let bytes = 0;
	for (const row of rows) {
		docs.push(toDoc(row));
		bytes += row.body?.length ?? 0;
		if (bytes > MAX_SYNC_BYTES) break;
	}
	const last = docs.at(-1);
	return last && { json: JSON.stringify(docs), last: { kind: last.kind, id: last.id } };
}

/** A game's feedback document with what just arrived added; undefined when that changes nothing. */
export function withFeedback(
	sql: SqlStorage,
	gameId: string,
	incoming: unknown[]
): { rev: number; body: unknown } | undefined {
	const existing = sql
		.exec<DocRow>(
			'SELECT kind, id, rev, updated_at, deleted, body FROM doc WHERE kind = ? AND id = ?',
			'feedback',
			gameId
		)
		.toArray()[0];
	const before =
		existing?.body && !existing.deleted ? parseSavedFeedback(JSON.parse(existing.body)) : [];
	const after = mergeFeedback(before, incoming);
	if (JSON.stringify(after) === JSON.stringify(before)) return undefined;
	return { rev: existing?.rev ?? 0, body: savedFeedback(after) };
}

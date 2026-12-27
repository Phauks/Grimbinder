import type { MessageRef } from '../src/lib/core/protocol/reports/reports-protocol.ts';

/** For when an admin deals with one: the reports not closed yet that it answers with it. */
const openWith = (sql: SqlStorage, same: string, ...values: SqlStorageValue[]): number[] =>
	sql
		.exec<{ id: number }>(
			`SELECT id FROM reports WHERE ${same} AND status NOT IN ('done', 'declined')`,
			...values
		)
		.toArray()
		.map(({ id }) => id);

/** Those about the same words. */
export const openAbout = (sql: SqlStorage, { chat, line }: MessageRef): number[] =>
	openWith(
		sql,
		"json_extract(message, '$.chat') = ? AND json_extract(message, '$.line') = ?",
		chat,
		line
	);

/** Those about the group itself. */
export const openAboutGroup = (sql: SqlStorage, code: string): number[] =>
	openWith(
		sql,
		"json_extract(about, '$.kind') = 'group' AND json_extract(about, '$.id') = ?",
		code
	);

/** The reports nobody has answered yet, by what they are about; kept in the ReportBox. */
import {
	RECORDING_CHAT,
	type MessageRef
} from '../src/lib/core/protocol/reports/reports-protocol.ts';

/** What an open report is about, when the report itself names no account. */
export interface OpenThing {
	report: number;
	/** A Workshop item. */
	item?: string;
	/** A call recording that is still there. */
	recording?: string;
}

const OPEN = "status NOT IN ('done', 'declined')";
const idsOf = (rows: SqlStorageCursor<{ id: number }>) => rows.toArray().map(({ id }) => id);

/** About the same words, for one decision to answer them all. */
export const openAbout = (sql: SqlStorage, { chat, line }: MessageRef): number[] =>
	idsOf(
		sql.exec<{ id: number }>(
			`SELECT id FROM reports WHERE json_extract(message, '$.chat') = ?
			 AND json_extract(message, '$.line') = ? AND ${OPEN}`,
			chat,
			line
		)
	);

/** About the group itself, for when an admin deletes it. */
export const openAboutGroup = (sql: SqlStorage, code: string): number[] =>
	idsOf(
		sql.exec<{ id: number }>(
			`SELECT id FROM reports WHERE json_extract(about, '$.kind') = 'group'
			 AND json_extract(about, '$.id') = ? AND ${OPEN}`,
			code
		)
	);

export const openThings = (sql: SqlStorage): OpenThing[] => [
	...sql
		.exec<{ report: number; item: string }>(
			`SELECT id AS report, json_extract(about, '$.id') AS item FROM reports
			 WHERE json_extract(about, '$.kind') = 'item' AND ${OPEN}`
		)
		.toArray(),
	...sql
		.exec<{ report: number; recording: string }>(
			`SELECT id AS report, json_extract(message, '$.line') AS recording FROM reports
			 WHERE json_extract(message, '$.chat') = ?
			 AND json_extract(message, '$.deleted') IS NULL AND ${OPEN}`,
			RECORDING_CHAT
		)
		.toArray()
];

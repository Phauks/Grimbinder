/**
 * The chat a room keeps, for as long as core/sync/slow-chat.ts says. In every game Town's, so that
 * people whose connection was lost, or who closed the app, get what they missed (Trevor,
 * 2026-12-24: "Messages sent in town don't arrive for everyone"; his pick "Yes, kept until the game
 * ends"). In a slow game the private messages between players too (plan M198; 2026-12-25, "Yes,
 * keep private chat"). No other chat is kept (room-chat.ts), nor any of the waiting room's.
 *
 * A line is only for the people the room knows were there when it was said, never for whoever has
 * their seat or role later, and stands only as it reads now, with no old words. It goes when its
 * writer deletes it or their account, when the Storyteller turns chat off or starts another game,
 * and with the room. Nothing here gives the Storyteller or an admin a private one.
 */
import { CHAT_MAX_MS, chatKept } from '../src/lib/core/sync/slow-chat.ts';
import { PRIVATE } from '../src/lib/core/sync/room-chat.ts';
import { TOWN, STORYTELLER } from '../src/lib/core/sync/room-voice.ts';
import { withoutHistory, type ChatLine } from '../src/lib/core/sync/chat-lines.ts';
import { everyTown } from '../src/lib/core/sync/room-game-towns.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { speakersOf } from './room-voice-roster.ts';

/**
 * `readers` is every speaker id a line is for, its writer too, as `,a,b,`. `past`: an earlier
 * Storyteller wrote it, so nobody here may change it.
 */
const TABLES = `
	CREATE TABLE IF NOT EXISTS kept_chat (
		seq INTEGER PRIMARY KEY AUTOINCREMENT,
		id TEXT NOT NULL UNIQUE,
		chat TEXT NOT NULL,
		at INTEGER NOT NULL,
		game TEXT,
		account TEXT,
		readers TEXT NOT NULL,
		past INTEGER NOT NULL DEFAULT 0,
		line TEXT NOT NULL
	);
	CREATE INDEX IF NOT EXISTS kept_chat_chat ON kept_chat (chat, seq);
	CREATE INDEX IF NOT EXISTS kept_chat_at ON kept_chat (at);
	CREATE TABLE IF NOT EXISTS kept_chat_reader (who TEXT PRIMARY KEY);
`;

/** The room a chat is in; `townChat` false where nothing said is kept (room-waiting.ts). */
export interface ChatHost {
	ctx: DurableObjectState;
	townChat?: false;
}

type Storage = Pick<DurableObjectStorage, 'sql'>;

function tables({ sql }: Storage): SqlStorage {
	// Each time, as closing a room deletes its tables with everything else.
	sql.exec(TABLES);
	return sql;
}

/** The chat a line belongs to, when it is one a room may keep: Town's, or two people's own. */
function chatOf(line: ChatLine): string | undefined {
	if (line.scope === TOWN) return TOWN;
	return line.scope === PRIVATE && line.to ? [line.from, line.to].sort().join('~') : undefined;
}

/** Keeps `line`, said to `who`, when this room keeps its chat; `account` is its writer's. */
export function keepLine(
	host: ChatHost,
	room: RoomState,
	line: ChatLine,
	who: string[],
	account?: string
): boolean {
	const chat = host.townChat === false ? undefined : chatOf(line);
	const kept = chat && chatKept(room);
	const most = kept && (chat === TOWN ? kept.town : kept.pair);
	if (!most) return false;
	const sql = tables(host.ctx.storage);
	sql.exec(
		'INSERT INTO kept_chat (id, chat, at, game, account, readers, line) VALUES (?, ?, ?, ?, ?, ?, ?)',
		line.id,
		chat,
		line.at,
		room.gameId ?? null,
		account ?? null,
		`,${who.join()},`,
		JSON.stringify(line)
	);
	for (const each of who) sql.exec('INSERT OR IGNORE INTO kept_chat_reader (who) VALUES (?)', each);
	sql.exec(
		`DELETE FROM kept_chat WHERE seq IN
		 (SELECT seq FROM kept_chat WHERE chat = ? ORDER BY seq DESC LIMIT -1 OFFSET ?)`,
		chat,
		most
	);
	return true;
}

type Row = { readers: string; past: number; line: string; account: string | null };

function find(host: ChatHost, id: string): Row | undefined {
	if (host.townChat === false) return undefined;
	return tables(host.ctx.storage)
		.exec<Row>('SELECT readers, past, line, account FROM kept_chat WHERE id = ?', id)
		.toArray()[0];
}

/** Who may change line `id`, if anyone, whom it was for, and its writer's account, when it is kept. */
export function keptLine(
	host: ChatHost,
	id: string
): { from?: string; to: string[]; account?: string } | undefined {
	const row = find(host, id);
	if (!row) return undefined;
	const { from } = parse(row);
	return {
		...(!row.past && { from }),
		to: row.readers.split(',').filter(Boolean),
		...(row.account && { account: row.account })
	};
}

/** Someone else is the Storyteller now: what the last one wrote isn't theirs to change. */
export function storytellerChanged({ ctx }: ChatHost): void {
	tables(ctx.storage).exec(
		"UPDATE kept_chat SET past = 1 WHERE json_extract(line, '$.from') = ?",
		STORYTELLER
	);
}

const parse = ({ line }: Pick<Row, 'line'>) => JSON.parse(line) as ChatLine;

/** Line `id` changed (its words, a reaction, a pin): the kept one does too, with no old words left. */
export function changeKeptLine(
	host: ChatHost,
	id: string,
	step: (lines: readonly ChatLine[]) => readonly ChatLine[]
): void {
	const row = find(host, id);
	if (!row) return;
	const now = withoutHistory(step([parse(row)])[0]);
	tables(host.ctx.storage).exec(
		'UPDATE kept_chat SET line = ? WHERE id = ?',
		JSON.stringify(now),
		id
	);
}

/** Whoever wrote line `id` deleted it. */
export function deleteKeptLine(host: ChatHost, id: string): void {
	tables(host.ctx.storage).exec('DELETE FROM kept_chat WHERE id = ?', id);
}

/** Every kept line that is for `speaker`, oldest first. */
export function linesFor(host: ChatHost, speaker: string): ChatLine[] {
	if (host.townChat === false) return [];
	return tables(host.ctx.storage)
		.exec<Row>(
			'SELECT line FROM kept_chat WHERE instr(readers, ?) > 0 ORDER BY seq',
			`,${speaker},`
		)
		.toArray()
		.map(parse);
}

export function forgetChat({ ctx, townChat }: ChatHost): void {
	if (townChat === false) return;
	const sql = tables(ctx.storage);
	sql.exec('DELETE FROM kept_chat');
	sql.exec('DELETE FROM kept_chat_reader');
}

/**
 * The room changed, or time went by: lines go with their game and with their age, and someone no
 * longer in the room gets none, even if they come back.
 */
export function settleChat(host: ChatHost, room: RoomState, now = Date.now()): void {
	if (host.townChat === false) return;
	// With several towns, each town's goes with its own game.
	const games = everyTown(room).flatMap((town) => (chatKept(town) ? [town.gameId ?? null] : []));
	if (!games.length) return forgetChat(host);
	const sql = tables(host.ctx.storage);
	const others = games.map(() => 'game IS NOT ?').join(' AND ');
	sql.exec(`DELETE FROM kept_chat WHERE at <= ? OR (${others})`, now - CHAT_MAX_MS, ...games);
	const here = new Set(speakersOf(room));
	for (const { who } of sql.exec<{ who: string }>('SELECT who FROM kept_chat_reader').toArray()) {
		if (!here.has(who)) forgetReader(host, who);
	}
}

/** `who` reads none of it any more, and a line nobody else reads goes. */
function forgetReader({ ctx }: ChatHost, who: string): void {
	const sql = tables(ctx.storage);
	const them = `,${who},`;
	sql.exec(
		"UPDATE kept_chat SET readers = replace(readers, ?, ',') WHERE instr(readers, ?) > 0",
		them,
		them
	);
	sql.exec('DELETE FROM kept_chat_reader WHERE who = ?', who);
	sql.exec("DELETE FROM kept_chat WHERE readers = ','");
}

/** When the oldest line is too old to keep; undefined with none. */
export function nextLineExpiry(storage: Storage): number | undefined {
	const { at } = tables(storage)
		.exec<{ at: number | null }>('SELECT MIN(at) AS at FROM kept_chat')
		.one();
	return at === null ? undefined : at + CHAT_MAX_MS;
}

/** What `account` wrote here, for "Download my data", or to tell its readers it goes. */
export function linesBy(host: ChatHost, account: string): (ChatLine & { readers: string[] })[] {
	return tables(host.ctx.storage)
		.exec<Row>('SELECT readers, line FROM kept_chat WHERE account = ? ORDER BY seq', account)
		.toArray()
		.map((row) => ({ ...parse(row), readers: row.readers.split(',').filter(Boolean) }));
}

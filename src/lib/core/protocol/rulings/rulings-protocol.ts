/**
 * Asking for a ruling during a game (plan M159, Trevor 2026-12-23: "posit a question about an
 * ongoing game and how to rule on something ... make sure people sign off, and storytellers should
 * choose who it goes out to"): what the app and the Worker (`worker/rulings/`) send each other.
 *
 *   GET  /api/rulings            -> 200 RulingsResponse
 *   POST /api/rulings/<action>   one of RULING_ACTIONS, its body below
 *
 * Nobody gets a question until they say yes to it, from their friends and from each group on its
 * own; the Storyteller picks who each question goes to, by name; and the accounts in the game's
 * room never get it. The general public (Trevor, 2026-12-25: "should allow for general public as
 * well") is one pick for the Storyteller: the server chooses who, from people 18 or over who said
 * yes, and names nobody until they answer. Each person says which games they know (Trevor,
 * 2026-12-25: "ppl should denote what games they are comfortable getting questions for"), and gets
 * no question about any other; only they are shown that list. Ids, words and the room's code travel in bodies, never in an address.
 */
import { cleanChatText } from '#lib/core/sync/room-chat.ts';
import type { ChatPerson } from '#lib/core/protocol/messages/messages-protocol.ts';
import type { GamePhase } from '#lib/core/rules/game-phase.ts';

export const RULINGS_API = '/api/rulings';

/** What an account may do, as `POST /api/rulings/<action>`. */
export const RULING_ACTIONS = [
	/** `{ from, on }`: whether you get questions `from` 'friends', 'public' or a group's chat. -> RulingsResponse */
	'agree',
	/** `{ games }`: the games you know, in place of the ones before. -> RulingsResponse */
	'games',
	/** `{ room?, gameId? }`: who the Storyteller of a game may ask about it. -> RulingAudience */
	'people',
	/** `{ room?, question, board?, to, public? }`: asks. An earlier question of yours still open closes. */
	'ask',
	/** `{ room?, id, to, public? }`: asks more people your open question. */
	'ask-more',
	/** `{ id }`: the board sent with a question. -> RulingBoard */
	'board',
	/** `{ id, pick, why }`: your answer; a second one replaces it. */
	'answer',
	/** `{ id, ruling }`: how you ruled, which closes your question; empty for no ruling. */
	'rule',
	/** `{ id, line }`: blocks who wrote the question (0) or an answer. */
	'block'
] as const;
export type RulingAction = (typeof RULING_ACTIONS)[number];

export function isRulingAction(value: string): value is RulingAction {
	return (RULING_ACTIONS as readonly string[]).includes(value);
}

export function rulingActionApi(action: RulingAction): string {
	return `${RULINGS_API}/${action}`;
}

export const MAX_QUESTION = 500;
export const MAX_WHY = 500;
/** One answer to pick from, or a ruling typed in when there are none. */
export const MAX_PICK = 80;
/** Enough for a big script's characters. */
export const MAX_PICKS = 300;
/** Answers a Storyteller writes out. */
export const MAX_OWN_PICKS = 8;
export const MAX_GAME_NAME = 100;
/** Games one person can say they know. */
export const MAX_KNOWN_GAMES = 100;
/** People one question goes to. */
export const MAX_ASKED = 100;
/** Questions one account may ask in a day. */
export const QUESTIONS_PER_DAY = 20;
/** People you don't know that one question goes to, chosen for you. */
export const MAX_PUBLIC = 20;
/** Times one account may ask the general public in a day, and in its first week. */
export const PUBLIC_PER_DAY = 5;
export const PUBLIC_PER_DAY_NEW = 2;
/** Questions from the general public one person gets in a day. */
export const PUBLIC_RECEIVED_PER_DAY = 5;
/** Nobody who hasn't opened the app for this long is asked: the game would wait for nothing. */
export const PUBLIC_QUIET_MS = 14 * 24 * 60 * 60 * 1000;
/** The board's JSON; a script with big pictures in it goes without its board. */
export const MAX_BOARD = 256 * 1024;
/** A question is deleted this long after it was asked, with its answers and board. */
export const RULING_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** The id in place of an answer's for the question itself (`block`, and a report). */
export const QUESTION_LINE = 0;

/** A night or a day, by number. */
type PlayedPhase = Exclude<GamePhase, { kind: 'setup' }>;

/** What the Storyteller writes, and what the app says about the game. */
export interface RulingQuestion {
	text: string;
	/** Answers to pick from; none asks for words. */
	picks: string[];
	/** The script's name; empty for none. */
	game: string;
	/**
	 * The game it is played in, by the id every account knows it by: the app's own, or its Workshop
	 * item. None for a game that isn't on the Workshop, which nobody can say they know.
	 */
	gameId?: string;
	players: number;
	/** The night or day it was asked on; none during setup. */
	phase?: PlayedPhase;
}

/** `ruled`: the Storyteller has ruled. `closed`: they went on without saying how. */
export type RulingState = 'open' | 'ruled' | 'closed';

export interface RulingAnswer {
	/** Counts from 1 in its question. */
	line: number;
	by: ChatPerson;
	/** One of the question's `picks`; empty when it has none. */
	pick: string;
	why: string;
	at: number;
}

interface Ruling extends RulingQuestion {
	id: string;
	at: number;
	state: RulingState;
	/** How the Storyteller ruled, once `ruled`. */
	ruling?: string;
	/** A board came with it. */
	board: boolean;
}

/** A question of yours: who it went to, and every answer so far. */
export interface AskedRuling extends Ruling {
	/** Those picked by name. */
	people: ChatPerson[];
	/** How many people from the general public it went to. */
	strangers: number;
	answers: RulingAnswer[];
}

/** A question someone asked you: only your own answer, so nobody follows the others. */
export interface ReceivedRuling extends Ruling {
	by: ChatPerson;
	/** It came to you as one of the general public, from someone you may not know. */
	stranger?: true;
	mine?: Omit<RulingAnswer, 'by'>;
}

/** Whether you get questions from a group you chat in. */
export interface RulingGroup {
	/** Its chat's id. */
	chat: string;
	name: string;
	on: boolean;
}

export interface RulingsResponse {
	/** The games you know, by `RulingQuestion.gameId`; none gets you no questions at all. */
	games: string[];
	/** You get your friends' questions. */
	friends: boolean;
	/** You get questions from the general public. */
	public: boolean;
	groups: RulingGroup[];
	/** Asked of you, the newest first. */
	received: ReceivedRuling[];
	/** Yours, the newest first. */
	asked: AskedRuling[];
}

/** Everyone who said yes to questions, knows the game and isn't in its room. */
export interface RulingAudience {
	friends: ChatPerson[];
	groups: { chat: string; name: string; people: ChatPerson[] }[];
	/** How many people of the general public a question would go to, at most. */
	public: number;
}

export interface RulingBoard {
	/** The board as JSON: `SharedGrimoire`, made by core/rulings/question-board.ts. */
	board: string;
}

function line(value: unknown, max: number): string {
	return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, max).trim() : '';
}

/** A question's words, an answer's reason: line breaks kept, cut to length; empty for none. */
export const cleanRulingText = (value: unknown, max: number): string =>
	(cleanChatText(value) ?? '').slice(0, max).trim();

/** One pick, or a ruling: a single line. */
export const cleanPick = (value: unknown): string => line(value, MAX_PICK);

/** The picks as stored: no empty ones, none twice; undefined when there is only one or too many. */
export function cleanPicks(value: unknown): string[] | undefined {
	if (!Array.isArray(value)) return undefined;
	const picks = [...new Set(value.map(cleanPick).filter(Boolean))];
	return picks.length === 1 || picks.length > MAX_PICKS ? undefined : picks;
}

/** An app game's id, or a Workshop item's. */
const GAME_ID = /^[a-z0-9-]{1,60}$/;
export const isGameId = (value: unknown): value is string =>
	typeof value === 'string' && GAME_ID.test(value);

/** The games someone says they know, each once; undefined for a list that isn't one. */
export function parseKnownGames(value: unknown): string[] | undefined {
	if (!Array.isArray(value) || !value.every(isGameId)) return undefined;
	const games = [...new Set(value)];
	return games.length > MAX_KNOWN_GAMES ? undefined : games;
}

function phaseOf(value: unknown): PlayedPhase | undefined {
	const { kind, number } = (value ?? {}) as Partial<PlayedPhase>;
	if (kind !== 'night' && kind !== 'day') return undefined;
	return Number.isInteger(number) && number! >= 0 && number! < 1000
		? { kind, number: number! }
		: undefined;
}

/** A question as it is stored; undefined when it can't be asked. */
export function parseQuestion(value: unknown): RulingQuestion | undefined {
	if (typeof value !== 'object' || value === null) return undefined;
	const { text, picks, game, gameId, players, phase } = value as Record<string, unknown>;
	const words = cleanRulingText(text, MAX_QUESTION);
	const choices = cleanPicks(picks);
	if (!words || !choices) return undefined;
	const when = phaseOf(phase);
	return {
		text: words,
		picks: choices,
		game: line(game, MAX_GAME_NAME),
		...(isGameId(gameId) && { gameId }),
		players: Number.isInteger(players) && (players as number) > 0 ? (players as number) : 0,
		...(when && { phase: when })
	};
}

/** What a report of a question or an answer names it by (`MessageRef.chat`). */
const REPORT_PREFIX = 'r-';
export const rulingReportId = (id: string): string => `${REPORT_PREFIX}${id}`;
/** The question's id in a report's; undefined for a report of a message. */
export function reportedRuling(chat: string): string | undefined {
	return chat.startsWith(REPORT_PREFIX) ? chat.slice(REPORT_PREFIX.length) : undefined;
}

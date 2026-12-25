/**
 * Who may ask whom about a live game, and what each sees of it (rulings-protocol.ts, plan M159).
 * Like messages (worker/messages/messages.ts), it runs in the shared data Worker, so one request
 * from the app is one call over the service binding, however many people a question goes to.
 *
 * - Nobody is asked until they say yes: once for their friends, and once for each group whose
 *   chat they joined. Leaving the group or its chat, or its owner turning the chat off, ends that.
 * - The Storyteller picks each person by name, only from those, and neither may block the other.
 * - The general public (Trevor, 2026-12-25) is the server's to choose, by chance, from everyone 18
 *   or over who said yes (pool.ts). The Storyteller hears how many, and who only once they answer.
 * - Each person says which games they know (Trevor, 2026-12-25), and is asked about no other. Only
 *   they are shown that list: a Storyteller isn't told who was left out for it.
 * - Nobody in the game's room is asked, and a person who joins the room later loses the question.
 * - Someone asked sees the question, their own answer and how it was ruled. Only who asked sees
 *   the others' answers.
 */
import {
	holdsAddress,
	ownCharacterWords,
	publicBoard
} from '../../src/lib/core/rulings/public-question.ts';
import { NEW_ACCOUNT_MS } from '../../src/lib/core/forum/forum.ts';
import { AGES } from '../../src/lib/core/ages.ts';
import {
	groupChatId,
	type ChatPerson
} from '../../src/lib/core/protocol/messages/messages-protocol.ts';
import {
	cleanPick,
	cleanRulingText,
	isGameId,
	MAX_ASKED,
	MAX_BOARD,
	MAX_PUBLIC,
	MAX_WHY,
	parseKnownGames,
	parseQuestion,
	PUBLIC_PER_DAY,
	PUBLIC_PER_DAY_NEW,
	QUESTION_LINE,
	type AskedRuling,
	type ReceivedRuling,
	type RulingAction,
	type RulingAudience,
	type RulingBoard,
	type RulingQuestion,
	type RulingsResponse
} from '../../src/lib/core/protocol/rulings/rulings-protocol.ts';
import type { PushAddress } from '../../src/lib/core/sync/web-push.ts';
import { isAdult, publicPlayRefusal, userStub } from '../account/objects.ts';
import { blockAccount, eitherBlocks, friendBook } from '../friends/routes.ts';
import {
	peopleOf,
	placeOf,
	type MessagesEnv,
	type Place,
	type Tell
} from '../messages/messages.ts';
import { devicesToPush } from '../friends/push-devices.ts';
import type { RulingDesk } from './desk.ts';
import type { RulingPool } from './pool.ts';
import type { KeptQuestion, RulingQuestionBox } from './question.ts';

export interface RulingsEnv extends MessagesEnv {
	RULING_DESKS: DurableObjectNamespace<RulingDesk>;
	RULING_QUESTIONS: DurableObjectNamespace<RulingQuestionBox>;
	RULING_POOLS: DurableObjectNamespace<RulingPool>;
}

/** The devices to notify of a new question, by account (the app Worker holds the push keys). */
export type RulingPush = { account: string; devices: PushAddress[] }[];

/** `strangers` get neither the Storyteller's name nor the script's, which others typed. */
export interface RulingPushes {
	to: RulingPush;
	game: string;
	strangers: RulingPush;
}

export type RulingsAnswer =
	| { ok: true; body: unknown; tell?: Tell; push?: RulingPushes }
	| { ok: false; status: number; error: string };

/** The game's room, as the app Worker read it: its code, and every account ever in it. */
export interface RulingRoom {
	code: string;
	accounts: string[];
}

const NOT_FOUND: RulingsAnswer = { ok: false, status: 404, error: 'Not found' };
const TOO_YOUNG: RulingsAnswer = {
	ok: false,
	status: 403,
	error: `The general public is for people ${AGES['public-rulings']} or over.`
};
const NO_LINKS: RulingsAnswer = {
	ok: false,
	status: 400,
	error: 'You can’t send links to people you don’t know.'
};
const NOT_TAKING: RulingsAnswer = {
	ok: false,
	status: 403,
	error: 'You can’t answer this question from the general public now.'
};
const CLOSED: RulingsAnswer = { ok: false, status: 409, error: 'This question is closed.' };

const deskOf = (env: RulingsEnv, account: string) =>
	env.RULING_DESKS.get(env.RULING_DESKS.idFromName(account));
const boxOf = (env: RulingsEnv, id: string) =>
	env.RULING_QUESTIONS.get(env.RULING_QUESTIONS.idFromName(id));

const poolOf = (env: RulingsEnv) => env.RULING_POOLS.get(env.RULING_POOLS.idFromName('all'));

const tellThem = (...to: string[]): Tell => ({ to, event: { type: 'rulings' } });

const inRoom = async (env: RulingsEnv, account: string, code: string): Promise<boolean> =>
	code !== '' && (await friendBook(env, account).roomsPrivately(Date.now())).includes(code);

/** The groups whose chat `me` is in, while it is on. */
async function chatGroups(env: RulingsEnv, me: string): Promise<Place[]> {
	const codes = await friendBook(env, me).groups();
	const places = await Promise.all(codes.map((code) => placeOf(env, me, groupChatId(code))));
	return places.filter((place): place is Place => !!place?.joined && !place.off);
}

/** Whether someone may get a question from `me`'s game: not in it, and neither blocks the other. */
function reachableFrom(
	env: RulingsEnv,
	me: string,
	room: RulingRoom | undefined
): (id: string) => Promise<boolean> {
	const playing = new Set([me, ...(room?.accounts ?? [])]);
	const checked = new Map<string, Promise<boolean>>();
	// Asked once each, in however many groups.
	return (id) => {
		const known = checked.get(id);
		if (known) return known;
		const check = (async () =>
			!playing.has(id) &&
			!(await eitherBlocks(env, me, id)) &&
			!(await inRoom(env, id, room?.code ?? '')))();
		checked.set(id, check);
		return check;
	};
}

/** Those of the general public ready for a question about `game`; nobody for one of no list. */
const readyFor = async (
	env: RulingsEnv,
	me: string,
	game: string | undefined,
	now: number
): Promise<string[]> => (game === undefined ? [] : poolOf(env).ready(me, game, now));

/** Up to `most` people of the general public who can get `me`'s question about `game` now. */
async function choosePublic(
	env: RulingsEnv,
	me: string,
	room: RulingRoom | undefined,
	game: string | undefined,
	already: readonly string[],
	most: number,
	now: number
): Promise<string[]> {
	const reachable = reachableFrom(env, me, room);
	const ready = (await readyFor(env, me, game, now)).filter((id) => !already.includes(id));
	const chosen: string[] = [];
	while (ready.length && chosen.length < most) {
		const next = ready.splice(0, most - chosen.length);
		const fit = await Promise.all(
			next.map(async (id) => !(await publicPlayRefusal(env, id)) && reachable(id))
		);
		chosen.push(...next.filter((_, i) => fit[i]));
	}
	return chosen;
}

/** Who `me` may ask about `game`, by id: friends who agreed, and each group's members who did. */
async function mayAsk(
	env: RulingsEnv,
	me: string,
	room: RulingRoom | undefined,
	game: string | undefined
): Promise<{ friends: string[]; groups: { chat: string; name: string; ids: string[] }[] }> {
	const reachable = reachableFrom(env, me, room);
	const only = async (ids: string[], agreed: (id: string) => Promise<boolean> | boolean) => {
		const kept = await Promise.all(ids.map(async (id) => (await agreed(id)) && reachable(id)));
		return ids.filter((_, i) => kept[i]);
	};
	const [links, places] = await Promise.all([
		friendBook(env, me).contents(Date.now()),
		chatGroups(env, me)
	]);
	const [friends, groups] = await Promise.all([
		only(
			links.friends.map(({ id }) => id),
			(id) => deskOf(env, id).agreesTo(game)
		),
		Promise.all(
			places.map(async ({ id: chat, name, members, chat: room }) => {
				const rulers = new Set(await room.rulers());
				return {
					chat,
					name,
					ids: await only(
						members.map(({ id }) => id),
						(id) => rulers.has(id) && deskOf(env, id).knows(game)
					)
				};
			})
		)
	]);
	return { friends, groups };
}

const byName = (a: ChatPerson, b: ChatPerson) => (a.username ?? '').localeCompare(b.username ?? '');

async function audience(
	env: RulingsEnv,
	me: string,
	room: RulingRoom | undefined,
	game: string | undefined
): Promise<RulingAudience> {
	const [{ friends, groups }, ready] = await Promise.all([
		mayAsk(env, me, room, game),
		readyFor(env, me, game, Date.now())
	]);
	const people = new Map(
		(await peopleOf(env, [...friends, ...groups.flatMap(({ ids }) => ids)])).map((person) => [
			person.id,
			person
		])
	);
	const named = (ids: string[]) =>
		ids
			.map((id) => people.get(id))
			.filter((person) => person !== undefined)
			.sort(byName);
	return {
		friends: named(friends),
		groups: groups.map(({ chat, name, ids }) => ({ chat, name, people: named(ids) })),
		public: Math.min(ready.length, MAX_PUBLIC)
	};
}

/** Whether `me` takes the general public's questions: they said yes, and that they are old enough. */
const openToPublic = async (env: RulingsEnv, me: string): Promise<boolean> =>
	(await deskOf(env, me).publicSeen()) !== undefined && isAdult(env, me);

/** Whether a question from the general public may still be answered; any other may. */
async function mayAnswer(env: RulingsEnv, me: string, kept: KeptQuestion): Promise<boolean> {
	if (!kept.strangers.includes(me)) return true;
	const both = await Promise.all([openToPublic(env, me), isAdult(env, kept.by)]);
	return !both.includes(false);
}

async function openMyself(env: RulingsEnv, me: string, now: number): Promise<void> {
	await Promise.all([deskOf(env, me).agreePublic(true, now), poolOf(env).join(me, now)]);
	await tellPool(env, me);
}

/** The pool hears which games `me` knows, which it keeps only for someone on its list. */
const tellPool = async (env: RulingsEnv, me: string): Promise<void> =>
	poolOf(env).knows(me, await deskOf(env, me).games());

/** `me` takes no more questions from the general public, and leaves the list they are chosen from. */
export async function closeToPublic(env: RulingsEnv, me: string): Promise<void> {
	await Promise.all([deskOf(env, me).agreePublic(false, 0), poolOf(env).leave(me)]);
}

/** Everything the page and the Storyteller's pane show `me`. */
export async function listRulings(env: RulingsEnv, me: string): Promise<RulingsResponse> {
	const desk = deskOf(env, me);
	const now = Date.now();
	if (await desk.seenDue(now)) await poolOf(env).join(me, now);
	const [games, friends, open, places, ids] = await Promise.all([
		desk.games(),
		desk.agrees(),
		openToPublic(env, me),
		chatGroups(env, me),
		desk.questions(now)
	]);
	const [groups, found] = await Promise.all([
		Promise.all(
			places.map(async ({ id: chat, name, chat: room }) => ({
				chat,
				name,
				on: (await room.rulers()).includes(me)
			}))
		),
		Promise.all(
			ids.map(async ({ id, mine }) => {
				const kept = await boxOf(env, id).read();
				if (!kept) await desk.drop(id);
				return kept && (mine ? mineOf(env, me, id, kept) : receivedOf(env, me, id, kept));
			})
		)
	]);
	const all = found.filter((ruling) => ruling !== undefined);
	return {
		games,
		friends,
		public: open,
		groups,
		received: all.filter((ruling) => 'by' in ruling),
		asked: all.filter((ruling) => 'people' in ruling)
	};
}

function shared(id: string, kept: KeptQuestion) {
	const { text, picks, game, gameId, players, phase, at, state, ruling, board } = kept;
	return {
		id,
		text,
		picks,
		game,
		...(gameId && { gameId }),
		players,
		...(phase && { phase }),
		at,
		state,
		...(state === 'ruled' && { ruling }),
		board
	};
}

async function mineOf(
	env: RulingsEnv,
	me: string,
	id: string,
	kept: KeptQuestion
): Promise<AskedRuling> {
	const blocked = await Promise.all(kept.answers.map(({ by }) => eitherBlocks(env, me, by)));
	const answers = kept.answers.filter((_, i) => !blocked[i]);
	const named = kept.asked.filter((who) => !kept.strangers.includes(who));
	const people = await peopleOf(env, [...named, ...answers.map(({ by }) => by)]);
	const byId = new Map(people.map((person) => [person.id, person]));
	return {
		...shared(id, kept),
		strangers: kept.strangers.length,
		people: named.map((who) => byId.get(who)!).sort(byName),
		answers: answers.map(({ by, ...answer }) => ({ ...answer, by: byId.get(by)! }))
	};
}

/**
 * A question as someone asked sees it. Undefined for one that isn't theirs to see any more: they
 * are in that game now, which takes it from them for good, one blocks the other, or it closed
 * before they answered. One from the general public goes too once either stops saying they are old
 * enough, or they stop taking those, unless they answered it.
 */
async function receivedOf(
	env: RulingsEnv,
	me: string,
	id: string,
	kept: KeptQuestion
): Promise<ReceivedRuling | undefined> {
	if (!kept.asked.includes(me)) return undefined;
	const [playing, blocked] = await Promise.all([
		inRoom(env, me, kept.room),
		eitherBlocks(env, me, kept.by)
	]);
	if (playing) {
		await Promise.all([boxOf(env, id).drop(me), deskOf(env, me).drop(id)]);
		return undefined;
	}
	const own = kept.answers.find(({ by }) => by === me);
	if (blocked || (kept.state === 'closed' && !own)) return undefined;
	if (!own && !(await mayAnswer(env, me, kept))) return undefined;
	const [by] = await peopleOf(env, [kept.by]);
	return {
		...shared(id, kept),
		by,
		...(kept.strangers.includes(me) && { stranger: true }),
		...(own && { mine: { line: own.line, pick: own.pick, why: own.why, at: own.at } })
	};
}

/** Who a question goes to now: those picked by name, and those chosen from the general public. */
interface Recipients {
	to: string[];
	strangers: string[];
}

/** Those a request picks who may be asked, each once; undefined when it names nobody or too many. */
async function pickedIn(
	env: RulingsEnv,
	me: string,
	room: RulingRoom | undefined,
	body: Record<string, unknown>,
	{ asked: already, strangers: had, gameId }: Pick<KeptQuestion, 'asked' | 'strangers' | 'gameId'>,
	now: number
): Promise<Recipients | undefined> {
	const picked = new Set(
		Array.isArray(body.to) ? body.to.filter((id) => typeof id === 'string') : []
	);
	const open = body.public === true;
	// The same few of the general public in all, however often they are asked.
	const more = open ? MAX_PUBLIC - had.length : 0;
	if ((!picked.size && !open) || picked.size + already.length + more > MAX_ASKED) return undefined;
	let to: string[] = [];
	if (picked.size) {
		const { friends, groups } = await mayAsk(env, me, room, gameId);
		const allowed = new Set([...friends, ...groups.flatMap(({ ids }) => ids)]);
		to = [...picked].filter((id) => allowed.has(id) && !already.includes(id));
	}
	const strangers =
		more > 0 ? await choosePublic(env, me, room, gameId, [...already, ...to], more, now) : [];
	return { to, strangers };
}

/** Why `me` can't send this to the general public; undefined when they can, which counts it. */
async function publicRefusal(
	env: RulingsEnv,
	me: string,
	{ text, picks }: Pick<RulingQuestion, 'text' | 'picks'>,
	now: number
): Promise<RulingsAnswer | undefined> {
	const since = (await userStub(env, me).profile())?.createdAt ?? now;
	if (holdsAddress(text, ...picks)) return NO_LINKS;
	const most = now - since < NEW_ACCOUNT_MS ? PUBLIC_PER_DAY_NEW : PUBLIC_PER_DAY;
	if (await deskOf(env, me).spendPublic(now, most)) return undefined;
	return {
		ok: false,
		status: 429,
		error: 'You’ve asked the general public as often as you can today. Try again tomorrow.'
	};
}

const NOBODY: RulingsAnswer = {
	ok: false,
	status: 409,
	error: 'Nobody you picked can be asked now.'
};

/** Puts the question on each one's list, and finds the devices to notify of it. */
async function deliver(
	env: RulingsEnv,
	id: string,
	{ to, strangers }: Recipients,
	game: string,
	now: number
): Promise<RulingPushes> {
	if (strangers.length) await poolOf(env).sentTo(strangers, now);
	const found = await Promise.all(
		[...to, ...strangers].map(async (account) => {
			await deskOf(env, account).note(id, false, now);
			const book = friendBook(env, account);
			// Someone in a game of their own finds it on the menu, without a buzz at the table.
			if ((await book.roomsPrivately(now)).length) return { account, devices: [] };
			return { account, devices: await devicesToPush(env, account, 'rulings') };
		})
	);
	const known = new Set(to);
	const heard = found.filter(({ devices }) => devices.length);
	return {
		to: heard.filter(({ account }) => known.has(account)),
		strangers: heard.filter(({ account }) => !known.has(account)),
		game
	};
}

/** `me`'s questions still open are over; who to tell. */
async function closeOpen(env: RulingsEnv, me: string, now: number): Promise<string[]> {
	const ids = (await deskOf(env, me).questions(now)).filter(({ mine }) => mine);
	const told = await Promise.all(
		ids.map(async ({ id }) => {
			const kept = await boxOf(env, id).read();
			if (kept?.state !== 'open') return [];
			await boxOf(env, id).close('');
			return kept.asked;
		})
	);
	return told.flat();
}

async function ask(
	env: RulingsEnv,
	me: string,
	room: RulingRoom | undefined,
	body: Record<string, unknown>
): Promise<RulingsAnswer> {
	const words: RulingQuestion | undefined = parseQuestion(body.question);
	const board = body.board ?? null;
	if (!words || (board !== null && (typeof board !== 'string' || board.length > MAX_BOARD))) {
		return NOT_FOUND;
	}
	if (body.public === true && !(await isAdult(env, me))) return TOO_YOUNG;
	const now = Date.now();
	const { gameId } = words;
	const picked = await pickedIn(env, me, room, body, { asked: [], strangers: [], gameId }, now);
	if (!picked) return NOT_FOUND;
	const { to, strangers } = picked;
	if (!to.length && !strangers.length) return NOBODY;
	const refused = strangers.length ? await publicRefusal(env, me, words, now) : undefined;
	if (refused) return refused;
	if (!(await deskOf(env, me).spend(now))) {
		return { ok: false, status: 429, error: 'You asked a lot today. Try again tomorrow.' };
	}
	const before = await closeOpen(env, me, now);
	const id = crypto.randomUUID();
	const kept = strangers.length
		? {
				words: { ...words, game: holdsAddress(words.game) ? '' : words.game },
				board: (board && publicBoard(board)) ?? null
			}
		: { words, board };
	await boxOf(env, id).ask(me, kept.words, picked, {
		room: room?.code ?? '',
		board: kept.board,
		now
	});
	await deskOf(env, me).note(id, true, now);
	const push = await deliver(env, id, picked, words.game, now);
	return {
		ok: true,
		body: await listRulings(env, me),
		tell: tellThem(me, ...before, ...to, ...strangers),
		push
	};
}

/** Runs one action for `me`, an account already signed in, about the game in `room` if it has one. */
export async function runRulings(
	env: RulingsEnv,
	me: string,
	action: RulingAction,
	body: Record<string, unknown>,
	room?: RulingRoom
): Promise<RulingsAnswer> {
	const list = async (tell?: Tell): Promise<RulingsAnswer> => ({
		ok: true,
		body: await listRulings(env, me),
		...(tell && { tell })
	});
	if (action === 'agree') {
		if (typeof body.on !== 'boolean' || typeof body.from !== 'string') return NOT_FOUND;
		if (body.from === 'friends') await deskOf(env, me).agree(body.on);
		else if (body.from === 'public') {
			if (body.on && !(await isAdult(env, me))) return TOO_YOUNG;
			if (body.on) await openMyself(env, me, Date.now());
			else await closeToPublic(env, me);
		} else {
			const group = (await chatGroups(env, me)).find(({ id }) => id === body.from);
			if (!group) return NOT_FOUND;
			await group.chat.takeRulings(me, body.on);
		}
		return list();
	}
	if (action === 'games') {
		const games = parseKnownGames(body.games);
		if (!games) return NOT_FOUND;
		await deskOf(env, me).setGames(games);
		await tellPool(env, me);
		return list();
	}
	if (action === 'people') {
		const game = isGameId(body.gameId) ? body.gameId : undefined;
		return { ok: true, body: await audience(env, me, room, game) };
	}
	if (action === 'ask') return ask(env, me, room, body);

	const id = body.id;
	const box = typeof id === 'string' && id.length <= 40 ? boxOf(env, id) : undefined;
	const kept = await box?.read();
	if (!box || !kept || typeof id !== 'string') return NOT_FOUND;
	const mine = kept.by === me;
	const received = mine ? undefined : await receivedOf(env, me, id, kept);
	if (!mine && !received) return NOT_FOUND;
	switch (action) {
		case 'board': {
			const board = await box.board();
			return board ? { ok: true, body: { board } satisfies RulingBoard } : NOT_FOUND;
		}
		case 'answer': {
			if (mine) return NOT_FOUND;
			if (kept.state !== 'open') return CLOSED;
			const [pick, why] = [cleanPick(body.pick), cleanRulingText(body.why, MAX_WHY)];
			if (kept.picks.length ? !kept.picks.includes(pick) : !why) return NOT_FOUND;
			if (kept.strangers.includes(me) && holdsAddress(why)) return NO_LINKS;
			// Also when it changes an answer they gave while they still might.
			if (!(await mayAnswer(env, me, kept))) return NOT_TAKING;
			await box.answer(me, kept.picks.length ? pick : '', why, Date.now());
			return list(tellThem(me, kept.by));
		}
		case 'rule': {
			if (!mine) return NOT_FOUND;
			if (kept.state !== 'open') return CLOSED;
			const ruling = cleanPick(body.ruling);
			if (kept.strangers.length && holdsAddress(ruling)) return NO_LINKS;
			await box.close(ruling);
			return list(tellThem(me, ...kept.asked));
		}
		case 'ask-more': {
			if (!mine) return NOT_FOUND;
			if (kept.state !== 'open') return CLOSED;
			// The room it was first asked from stays out of it too.
			if (body.public === true && !(await isAdult(env, me))) return TOO_YOUNG;
			const now = Date.now();
			const picked = await pickedIn(env, me, room, body, kept, now);
			if (!picked) return NOT_FOUND;
			const { to, strangers } = picked;
			if (!to.length && !strangers.length) return NOBODY;
			if (strangers.length) {
				const refused = await publicRefusal(env, me, kept, now);
				if (refused) return refused;
				const board = await box.board();
				await box.openUp(
					holdsAddress(kept.game) ? '' : kept.game,
					(board && publicBoard(board)) ?? null
				);
			}
			await box.askMore(picked);
			const push = await deliver(env, id, picked, kept.game, now);
			return {
				ok: true,
				body: await listRulings(env, me),
				tell: tellThem(me, ...to, ...strangers),
				push
			};
		}
		case 'block': {
			const writer =
				body.line === QUESTION_LINE
					? kept.by
					: mine
						? kept.answers.find(({ line }) => line === body.line)?.by
						: undefined;
			if (!writer || writer === me) return NOT_FOUND;
			await blockAccount(env, me, writer);
			return list();
		}
	}
}

/** An account is being deleted: its questions go, and its answers from everyone else's. */
export async function forgetRulings(env: RulingsEnv, me: string): Promise<void> {
	const desk = deskOf(env, me);
	const ids = await desk.questions(Date.now());
	await Promise.all(
		ids.map(({ id, mine }) => (mine ? boxOf(env, id).erase() : boxOf(env, id).drop(me)))
	);
	await Promise.all([desk.erase(), poolOf(env).leave(me)]);
}

/** For "Download my data": what `me` agreed to, asked and answered. Others' answers are theirs. */
export async function exportRulings(env: RulingsEnv, me: string): Promise<object> {
	const { games, friends, public: open, groups, received, asked } = await listRulings(env, me);
	const words = ({
		text,
		picks,
		game,
		gameId,
		players,
		phase,
		at,
		state,
		ruling
	}: ReceivedRuling | AskedRuling) => ({
		text,
		picks,
		game,
		gameId,
		players,
		phase,
		at,
		state,
		ruling
	});
	return {
		/** The games they said they know, each by its id or its Workshop item's. */
		games,
		friends,
		generalPublic: open,
		/** The day the app was last open, kept only while the general public may ask. */
		lastOpened: await deskOf(env, me).publicSeen(),
		groups: groups.filter(({ on }) => on).map(({ name }) => name),
		asked: await Promise.all(
			asked.map(async (question) => ({
				...words(question),
				people: question.people.map((person) => person.username),
				generalPublic: question.strangers,
				board: question.board ? await boxOf(env, question.id).board() : undefined
			}))
		),
		answered: received.flatMap(({ text, mine }) =>
			mine ? [{ question: text, pick: mine.pick, why: mine.why, at: mine.at }] : []
		)
	};
}

/** Of what a report keeps; a big script's characters could go on for pages. */
const MAX_REPORTED = 20_000;

const answerOn = (kept: KeptQuestion, line: string) =>
	kept.answers.find((answer) => String(answer.line) === line);

/**
 * What a report of a question or an answer keeps (worker/reports.ts): every word someone wrote in
 * it, with the script's name, the ruling and the script's own characters, and the question an
 * answer is to. Undefined when `me` can't see it.
 */
export async function rulingSeenBy(
	env: RulingsEnv,
	me: string,
	id: string,
	line: string
): Promise<string | undefined> {
	const box = boxOf(env, id);
	const kept = await box.read();
	if (!kept || (kept.by !== me && !kept.asked.includes(me))) return undefined;
	const characters = kept.board ? ownCharacterWords((await box.board()) ?? '') : [];
	const question = [kept.text, ...kept.picks, kept.ruling, kept.game, ...characters]
		.filter(Boolean)
		.join('\n')
		.slice(0, MAX_REPORTED);
	if (line === String(QUESTION_LINE)) return question;
	const answer = answerOn(kept, line);
	if (!answer || (kept.by !== me && answer.by !== me)) return undefined;
	return `${question}\n\n${[answer.pick, answer.why].filter(Boolean).join('\n')}`;
}

/** Who asked a reported question, or wrote the answer. */
export async function rulingAuthor(
	env: RulingsEnv,
	id: string,
	line: string
): Promise<string | undefined> {
	const kept = await boxOf(env, id).read();
	return line === String(QUESTION_LINE) ? kept?.by : kept && answerOn(kept, line)?.by;
}

/** An admin takes down a reported question, with its answers, or one answer. Who to tell. */
export async function takeDownRuling(env: RulingsEnv, id: string, line: string): Promise<Tell> {
	const box = boxOf(env, id);
	const kept = await box.read();
	if (!kept) return tellThem();
	if (line === String(QUESTION_LINE)) {
		await box.erase();
		return tellThem(kept.by, ...kept.asked);
	}
	await box.deleteAnswer(Number(line));
	const writer = answerOn(kept, line)?.by;
	return tellThem(kept.by, ...(writer ? [writer] : []));
}

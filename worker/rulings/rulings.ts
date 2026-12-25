/**
 * Who may ask whom about a live game, and what each sees of it (rulings-protocol.ts, plan M159).
 * Like messages (worker/messages/messages.ts), it runs in the shared data Worker, so one request
 * from the app is one call over the service binding, however many people a question goes to.
 *
 * - Nobody is asked until they say yes: once for their friends, and once for each group whose
 *   chat they joined. Leaving the group or its chat, or its owner turning the chat off, ends that.
 * - The Storyteller picks each person by name, only from those, and neither may block the other.
 * - Nobody in the game's room is asked, and a person who joins the room later loses the question.
 * - Someone asked sees the question, their own answer and how it was ruled. Only who asked sees
 *   the others' answers.
 */
import {
	groupChatId,
	type ChatPerson
} from '../../src/lib/core/protocol/messages/messages-protocol.ts';
import {
	cleanPick,
	cleanRulingText,
	MAX_ASKED,
	MAX_BOARD,
	MAX_WHY,
	parseQuestion,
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
import type { KeptQuestion, RulingQuestionBox } from './question.ts';

export interface RulingsEnv extends MessagesEnv {
	RULING_DESKS: DurableObjectNamespace<RulingDesk>;
	RULING_QUESTIONS: DurableObjectNamespace<RulingQuestionBox>;
}

/** The devices to notify of a new question, by account (the app Worker holds the push keys). */
export type RulingPush = { account: string; devices: PushAddress[] }[];

export type RulingsAnswer =
	| { ok: true; body: unknown; tell?: Tell; push?: { to: RulingPush; game: string } }
	| { ok: false; status: number; error: string };

/** The game's room, as the app Worker read it: its code, and every account ever in it. */
export interface RulingRoom {
	code: string;
	accounts: string[];
}

const NOT_FOUND: RulingsAnswer = { ok: false, status: 404, error: 'Not found' };
const CLOSED: RulingsAnswer = { ok: false, status: 409, error: 'This question is closed.' };

const deskOf = (env: RulingsEnv, account: string) =>
	env.RULING_DESKS.get(env.RULING_DESKS.idFromName(account));
const boxOf = (env: RulingsEnv, id: string) =>
	env.RULING_QUESTIONS.get(env.RULING_QUESTIONS.idFromName(id));

const tellThem = (...to: string[]): Tell => ({ to, event: { type: 'rulings' } });

const inRoom = async (env: RulingsEnv, account: string, code: string): Promise<boolean> =>
	code !== '' && (await friendBook(env, account).roomsPrivately(Date.now())).includes(code);

/** The groups whose chat `me` is in, while it is on. */
async function chatGroups(env: RulingsEnv, me: string): Promise<Place[]> {
	const codes = await friendBook(env, me).groups();
	const places = await Promise.all(codes.map((code) => placeOf(env, me, groupChatId(code))));
	return places.filter((place): place is Place => !!place?.joined && !place.off);
}

/** Who `me` may ask, by id: friends who agreed, and each group's members who did. */
async function mayAsk(
	env: RulingsEnv,
	me: string,
	room: RulingRoom | undefined
): Promise<{ friends: string[]; groups: { chat: string; name: string; ids: string[] }[] }> {
	const playing = new Set([me, ...(room?.accounts ?? [])]);
	const checked = new Map<string, Promise<boolean>>();
	/** Not in the game, and neither blocks the other. Asked once each, in however many groups. */
	const reachable = (id: string): Promise<boolean> => {
		const known = checked.get(id);
		if (known) return known;
		const check = (async () =>
			!playing.has(id) &&
			!(await eitherBlocks(env, me, id)) &&
			!(await inRoom(env, id, room?.code ?? '')))();
		checked.set(id, check);
		return check;
	};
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
			(id) => deskOf(env, id).agrees()
		),
		Promise.all(
			places.map(async ({ id: chat, name, members, chat: room }) => {
				const rulers = new Set(await room.rulers());
				return {
					chat,
					name,
					ids: await only(
						members.map(({ id }) => id),
						(id) => rulers.has(id)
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
	room: RulingRoom | undefined
): Promise<RulingAudience> {
	const { friends, groups } = await mayAsk(env, me, room);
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
		groups: groups.map(({ chat, name, ids }) => ({ chat, name, people: named(ids) }))
	};
}

/** Everything the page and the Storyteller's pane show `me`. */
export async function listRulings(env: RulingsEnv, me: string): Promise<RulingsResponse> {
	const desk = deskOf(env, me);
	const [friends, places, ids] = await Promise.all([
		desk.agrees(),
		chatGroups(env, me),
		desk.questions(Date.now())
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
		friends,
		groups,
		received: all.filter((ruling) => 'by' in ruling),
		asked: all.filter((ruling) => 'people' in ruling)
	};
}

function shared(id: string, kept: KeptQuestion) {
	const { text, picks, game, players, phase, at, state, ruling, board } = kept;
	return {
		id,
		text,
		picks,
		game,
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
	const people = await peopleOf(env, [...kept.asked, ...answers.map(({ by }) => by)]);
	const byId = new Map(people.map((person) => [person.id, person]));
	return {
		...shared(id, kept),
		people: kept.asked.map((who) => byId.get(who)!).sort(byName),
		answers: answers.map(({ by, ...answer }) => ({ ...answer, by: byId.get(by)! }))
	};
}

/**
 * A question as someone asked sees it. Undefined for one that isn't theirs to see any more: they
 * are in that game now, which takes it from them for good, one blocks the other, or it closed
 * before they answered.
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
	const [by] = await peopleOf(env, [kept.by]);
	return {
		...shared(id, kept),
		by,
		...(own && { mine: { line: own.line, pick: own.pick, why: own.why, at: own.at } })
	};
}

/** The people picked in a request who may be asked, each once; undefined when it names too many. */
async function pickedIn(
	env: RulingsEnv,
	me: string,
	room: RulingRoom | undefined,
	value: unknown,
	already: readonly string[] = []
): Promise<string[] | undefined> {
	const picked = new Set(Array.isArray(value) ? value.filter((id) => typeof id === 'string') : []);
	if (!picked.size || picked.size + already.length > MAX_ASKED) return undefined;
	const { friends, groups } = await mayAsk(env, me, room);
	const allowed = new Set([...friends, ...groups.flatMap(({ ids }) => ids)]);
	return [...picked].filter((id) => allowed.has(id) && !already.includes(id));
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
	to: string[],
	game: string,
	now: number
): Promise<{ to: RulingPush; game: string }> {
	const found = await Promise.all(
		to.map(async (account) => {
			await deskOf(env, account).note(id, false, now);
			const book = friendBook(env, account);
			// Someone in a game of their own finds it on the menu, without a buzz at the table.
			if ((await book.roomsPrivately(now)).length) return { account, devices: [] };
			return { account, devices: await devicesToPush(env, account, 'rulings') };
		})
	);
	return { to: found.filter(({ devices }) => devices.length), game };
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
	const to = await pickedIn(env, me, room, body.to);
	if (!to) return NOT_FOUND;
	if (!to.length) return NOBODY;
	const now = Date.now();
	if (!(await deskOf(env, me).spend(now))) {
		return { ok: false, status: 429, error: 'You asked a lot today. Try again tomorrow.' };
	}
	const before = await closeOpen(env, me, now);
	const id = crypto.randomUUID();
	await boxOf(env, id).ask(me, words, to, { room: room?.code ?? '', board, now });
	await deskOf(env, me).note(id, true, now);
	const push = await deliver(env, id, to, words.game, now);
	return {
		ok: true,
		body: await listRulings(env, me),
		tell: tellThem(me, ...before, ...to),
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
		else {
			const group = (await chatGroups(env, me)).find(({ id }) => id === body.from);
			if (!group) return NOT_FOUND;
			await group.chat.takeRulings(me, body.on);
		}
		return list();
	}
	if (action === 'people') return { ok: true, body: await audience(env, me, room) };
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
			await box.answer(me, kept.picks.length ? pick : '', why, Date.now());
			return list(tellThem(me, kept.by));
		}
		case 'rule': {
			if (!mine) return NOT_FOUND;
			if (kept.state !== 'open') return CLOSED;
			await box.close(cleanPick(body.ruling));
			return list(tellThem(me, ...kept.asked));
		}
		case 'ask-more': {
			if (!mine) return NOT_FOUND;
			if (kept.state !== 'open') return CLOSED;
			// The room it was first asked from stays out of it too.
			const to = await pickedIn(env, me, room, body.to, kept.asked);
			if (!to) return NOT_FOUND;
			if (!to.length) return NOBODY;
			await box.askMore(to);
			const push = await deliver(env, id, to, kept.game, Date.now());
			return { ok: true, body: await listRulings(env, me), tell: tellThem(me, ...to), push };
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
	await desk.erase();
}

/** For "Download my data": what `me` agreed to, asked and answered. Others' answers are theirs. */
export async function exportRulings(env: RulingsEnv, me: string): Promise<object> {
	const { friends, groups, received, asked } = await listRulings(env, me);
	const words = ({
		text,
		picks,
		game,
		players,
		phase,
		at,
		state,
		ruling
	}: ReceivedRuling | AskedRuling) => ({
		text,
		picks,
		game,
		players,
		phase,
		at,
		state,
		ruling
	});
	return {
		friends,
		groups: groups.filter(({ on }) => on).map(({ name }) => name),
		asked: await Promise.all(
			asked.map(async (question) => ({
				...words(question),
				people: question.people.map((person) => person.username),
				board: question.board ? await boxOf(env, question.id).board() : undefined
			}))
		),
		answered: received.flatMap(({ text, mine }) =>
			mine ? [{ question: text, pick: mine.pick, why: mine.why, at: mine.at }] : []
		)
	};
}

const answerOn = (kept: KeptQuestion, line: string) =>
	kept.answers.find((answer) => String(answer.line) === line);

/**
 * What a report of a question or an answer keeps (worker/reports.ts): its words, with the question
 * an answer is to. Undefined when `me` can't see it.
 */
export async function rulingSeenBy(
	env: RulingsEnv,
	me: string,
	id: string,
	line: string
): Promise<string | undefined> {
	const kept = await boxOf(env, id).read();
	if (!kept || (kept.by !== me && !kept.asked.includes(me))) return undefined;
	const question = [kept.text, ...kept.picks].join('\n');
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

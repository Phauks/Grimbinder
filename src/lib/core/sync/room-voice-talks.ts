/**
 * Private talks in online play's call (Trevor, 2026-12-22): a player invites others, and those
 * who join hear, see and type to only each other until they leave. The game says whether the
 * table can see who is talking ("by game it can show it player chats are hidden or public
 * knowledge"), by day and at night, in its communication part. What is said is private either
 * way: the room, never a phone, decides who receives whom (room-voice.ts `reaches`).
 *
 * Spectators may watch any talk, a hidden one too, and its people are told who watches (Trevor,
 * 2026-12-22: "Hidden talks not hidden from viewers, but show that number of viewers or names are
 * watching"). A watcher hears and sees that talk alone, and is heard by nobody. Someone who
 * follows a player watches the talk that player is in, if they let them, and chooses no other.
 *
 * A player may ask the Storyteller into a talk as they ask anyone else (Trevor, 2026-12-24: "Need
 * to be able to select storyteller for players so they can request a private chat"). The
 * Storyteller always knows who is talking, may join a talk, seen by those in it, and may end
 * one, but never listens unseen. A talk ends when one person is left, when day or night begins,
 * and when the Storyteller calls everyone back to Town.
 */
import {
	communicationOf,
	hasMedia,
	silenced,
	STORYTELLER,
	type Communication,
	type VoiceMember,
	type VoiceState,
	type VoiceView
} from './room-voice.ts';
import {
	endTalks,
	talkOf,
	talkSeenBy,
	withTalks,
	type VoiceTalk
} from './room-voice-talk-state.ts';

/** Whether the table sees private talks, doesn't, or has none. */
export type TalkRule = 'shown' | 'hidden' | 'off';

/** Whether a game has private talks at any time. */
export function hasTalks(rules: Communication | undefined): boolean {
	return [rules?.talksDay, rules?.talksNight].some((rule) => rule === 'shown' || rule === 'hidden');
}

/** What the game says of private talks in this phase; one that says nothing has none. */
export function talkRule(voice: VoiceState): TalkRule {
	const rules = communicationOf(voice);
	return (voice.phase === 'day' ? rules.talksDay : rules.talksNight) ?? 'off';
}

/**
 * Whether `who` may be in a private talk now: a seated player, where the game has them and the
 * call is on, whom the Storyteller isn't talking with and the game doesn't keep silent.
 */
export function mayTalk(voice: VoiceState, members: readonly VoiceMember[], who: string): boolean {
	return (
		talkRule(voice) !== 'off' &&
		hasMedia(voice) &&
		!voice.movementLocked &&
		!voice.call?.includes(who) &&
		!silenced(voice, members, who) &&
		members.some((member) => member.memberId === who && member.seated)
	);
}

/** Whether `who` may watch private talks now: a spectator, where the game has them. */
export function mayWatch(voice: VoiceState, members: readonly VoiceMember[], who: string): boolean {
	return (
		talkRule(voice) !== 'off' &&
		hasMedia(voice) &&
		members.some((member) => member.memberId === who && !member.seated)
	);
}

/** Whom `who` is taken along with, so they choose no talk themselves. */
const alongWith = (members: readonly VoiceMember[], who: string) =>
	members.find((member) => member.memberId === who)?.along;

/**
 * Who comes along into a talk of `people`: whoever follows one of them, if that player lets them
 * and nobody there blocked them or is blocked by them.
 */
export function comersTo(
	voice: VoiceState,
	members: readonly VoiceMember[],
	people: readonly string[]
): string[] {
	return members
		.filter(
			({ memberId, along }) =>
				along !== undefined &&
				people.includes(along) &&
				mayWatch(voice, members, memberId) &&
				!voice.apart?.[memberId]?.some((id) => people.includes(id))
		)
		.map((member) => member.memberId);
}

/** What a device may ask of private talks, on the room socket beside the call's own messages. */
export type TalkClientMessage = { type: 'voice-talk' } & TalkAction;

export type TalkAction =
	/** Ask `members` into this person's talk, or into a new one. */
	| { do: 'invite'; members: string[] }
	/** Take back every invitation this person sent, and their asks to join. */
	| { do: 'cancel' }
	/** Answer an invitation. */
	| { do: 'join' | 'decline'; talk: string }
	/** Ask those in a talk the table sees to be let in. */
	| { do: 'ask'; talk: string }
	/** Someone in the talk answers `member`, who asked. */
	| { do: 'let-in' | 'turn-away'; member: string }
	/** Out of the talk this person is in, or watches. */
	| { do: 'leave' }
	/** A spectator's: watch a talk, instead of any they watch now. */
	| { do: 'watch'; talk: string }
	/** The Storyteller's: join a talk, or end it. */
	| { do: 'enter' | 'end'; talk: string };

const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 64;

/** A message about private talks from a device, checked; `null` when it isn't one. */
export function parseTalkMessage(raw: unknown): TalkClientMessage | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const m = raw as Record<string, unknown>;
	if (m.type !== 'voice-talk') return null;
	const type = m.type;
	switch (m.do) {
		case 'invite':
			return Array.isArray(m.members) && m.members.length > 0 && m.members.every(isId)
				? { type, do: m.do, members: m.members.slice(0, 40) }
				: null;
		case 'cancel':
		case 'leave':
			return { type, do: m.do };
		case 'let-in':
		case 'turn-away':
			return isId(m.member) ? { type, do: m.do, member: m.member } : null;
		case 'join':
		case 'decline':
		case 'ask':
		case 'watch':
		case 'enter':
		case 'end':
			return isId(m.talk) ? { type, do: m.do, talk: m.talk } : null;
		default:
			return null;
	}
}

/** `talk` with `who` not watching it. */
function unwatched(talk: VoiceTalk, who: string): VoiceTalk {
	if (!talk.watching?.includes(who)) return talk;
	const { watching, along, ...rest } = talk;
	const left = watching.filter((id) => id !== who);
	const taken = along?.filter((id) => id !== who);
	return {
		...rest,
		...(left.length && { watching: left }),
		...(taken?.length && { along: taken })
	};
}

/** `talks` with `who` watching the one with this id, and no other. */
const watchedBy = (talks: readonly VoiceTalk[], who: string, id: string | undefined): VoiceTalk[] =>
	talks.map((talk) => {
		if (talk.id !== id) return unwatched(talk, who);
		return talk.watching?.includes(who)
			? talk
			: { ...talk, watching: [...(talk.watching ?? []), who] };
	});

const without = (talk: VoiceTalk, who: string): VoiceTalk => ({
	...talk,
	people: talk.people.filter((id) => id !== who),
	invited: talk.invited.filter((invite) => invite.by !== who)
});

/** `who` goes into talk `id`, out of any other; it begins once two are in it. */
function enter(voice: VoiceState, id: string, who: string, now: number): VoiceState {
	const talks = (voice.talks ?? []).map((talk) => {
		if (talk.id !== id) return without(talk, who);
		const people = [...talk.people.filter((other) => other !== who), who];
		return {
			...talk,
			people,
			invited: talk.invited.filter((invite) => invite.who !== who),
			asking: talk.asking.filter((other) => other !== who),
			...(talk.since === undefined && people.length > 1 ? { since: now } : {})
		};
	});
	return withTalks(voice, talks);
}

function change(
	voice: VoiceState,
	id: string,
	next: (talk: VoiceTalk) => VoiceTalk | undefined
): VoiceState {
	const talks = (voice.talks ?? []).flatMap((talk) => (talk.id === id ? (next(talk) ?? []) : talk));
	return withTalks(voice, talks);
}

/** The Storyteller goes into talk `id`, out of a word they were having with someone (`voice-call`). */
function storytellerEnters(voice: VoiceState, id: string, now: number): VoiceState {
	return { ...enter(voice, id, STORYTELLER, now), call: undefined };
}

/** The talk `who` is in, or has invited others to and waits for them in. */
const ownTalk = (voice: VoiceState, who: string) =>
	voice.talks?.find((talk) => talk.people.includes(who));

function invite(
	voice: VoiceState,
	members: readonly VoiceMember[],
	who: string,
	ids: readonly string[],
	at: { id: string; now: number }
): VoiceState {
	const own = ownTalk(voice, who);
	const st = who === STORYTELLER;
	// The Storyteller invites only into a talk they joined: their own is `voice-call`.
	if (st ? !own : !mayTalk(voice, members, who)) return voice;
	const asked = [...new Set(ids)].filter(
		(id) =>
			id !== who &&
			(id === STORYTELLER || mayTalk(voice, members, id)) &&
			!own?.people.includes(id) &&
			!own?.invited.some((other) => other.who === id)
	);
	if (!asked.length) return voice;
	// Whoever already asks to join comes in at once.
	const waiting = asked.filter((id) => own?.asking.includes(id));
	const invited = asked.filter((id) => !waiting.includes(id)).map((id) => ({ who: id, by: who }));
	if (!own) {
		const talk: VoiceTalk = { id: at.id, people: [who], invited, asking: [] };
		return withTalks(voice, [...(voice.talks ?? []), talk]);
	}
	const next = change(voice, own.id, (talk) => ({
		...talk,
		invited: [...talk.invited, ...invited]
	}));
	return waiting.reduce((state, id) => enter(state, own.id, id, at.now), next);
}

/**
 * What `sender` asks for, applied: unchanged when they may not. `at` holds a new talk's id
 * (starting with `talk-`) and the time.
 */
export function applyTalk(
	voice: VoiceState,
	members: readonly VoiceMember[],
	sender: string,
	action: TalkAction,
	at: { id: string; now: number }
): VoiceState {
	const st = sender === STORYTELLER;
	const find = (id: string) => voice.talks?.find((talk) => talk.id === id);
	switch (action.do) {
		case 'invite':
			return invite(voice, members, sender, action.members, at);
		case 'cancel': {
			const mine = (talk: VoiceTalk) =>
				talk.asking.includes(sender) || talk.invited.some((one) => one.by === sender);
			if (!voice.talks?.some(mine)) return voice;
			return withTalks(
				voice,
				voice.talks.map((talk) => ({
					...talk,
					asking: talk.asking.filter((id) => id !== sender),
					invited: talk.invited.filter((one) => one.by !== sender)
				}))
			);
		}
		case 'join':
			if (!find(action.talk)?.invited.some((one) => one.who === sender)) return voice;
			if (st) return storytellerEnters(voice, action.talk, at.now);
			return mayTalk(voice, members, sender) ? enter(voice, action.talk, sender, at.now) : voice;
		case 'decline':
			if (!find(action.talk)?.invited.some((one) => one.who === sender)) return voice;
			return change(voice, action.talk, (talk) => ({
				...talk,
				invited: talk.invited.filter((one) => one.who !== sender)
			}));
		case 'ask': {
			const talk = find(action.talk);
			// Only a talk the table can see; asking about a hidden one would say it exists.
			if (talkRule(voice) !== 'shown' || talk?.since === undefined) return voice;
			if (talk.people.includes(sender) || talk.asking.includes(sender)) return voice;
			if (!mayTalk(voice, members, sender)) return voice;
			if (talk.invited.some((one) => one.who === sender))
				return enter(voice, talk.id, sender, at.now);
			return change(voice, talk.id, (t) => ({ ...t, asking: [...t.asking, sender] }));
		}
		case 'let-in':
		case 'turn-away': {
			const own = talkOf(voice, sender);
			if (!own?.asking.includes(action.member)) return voice;
			if (action.do === 'let-in' && mayTalk(voice, members, action.member))
				return enter(voice, own.id, action.member, at.now);
			return change(voice, own.id, (talk) => ({
				...talk,
				asking: talk.asking.filter((id) => id !== action.member)
			}));
		}
		case 'leave': {
			const own = ownTalk(voice, sender);
			if (own) return change(voice, own.id, (talk) => without(talk, sender));
			if (!talkSeenBy(voice, sender) || alongWith(members, sender)) return voice;
			return withTalks(
				voice,
				voice.talks!.map((talk) => unwatched(talk, sender))
			);
		}
		case 'watch': {
			const talk = find(action.talk);
			if (talk?.since === undefined || talk.watching?.includes(sender)) return voice;
			if (!mayWatch(voice, members, sender) || alongWith(members, sender)) return voice;
			return withTalks(voice, watchedBy(voice.talks!, sender, talk.id));
		}
		case 'enter':
			return st && find(action.talk)?.since !== undefined
				? storytellerEnters(voice, action.talk, at.now)
				: voice;
		case 'end':
			return st && find(action.talk) ? change(voice, action.talk, () => undefined) : voice;
	}
}

/**
 * The talks after the room, the game or the Storyteller changed: whoever may no longer be in one
 * (they left, stood up, were called by the Storyteller) is out of it, and all end where the game
 * has none now. Unchanged when nothing does.
 */
export function settleTalks(voice: VoiceState, members: readonly VoiceMember[]): VoiceState {
	if (!voice.talks) return voice;
	if (talkRule(voice) === 'off' || !hasMedia(voice)) return endTalks(voice);
	const may = (who: string) => who === STORYTELLER || mayTalk(voice, members, who);
	const next = withTalks(
		voice,
		voice.talks.map((talk) => ({
			...(talk.watching ?? []).reduce(
				(kept, who) => (mayWatch(voice, members, who) ? kept : unwatched(kept, who)),
				talk
			),
			people: talk.people.filter(may),
			invited: talk.invited.filter((one) => may(one.who) && may(one.by)),
			asking: talk.asking.filter(may)
		}))
	);
	const talks =
		next.talks &&
		members.reduce<VoiceTalk[]>((all, { memberId, along }) => {
			if (along === undefined)
				return all.map((talk) =>
					talk.along?.includes(memberId) ? unwatched(talk, memberId) : talk
				);
			const talk = talkOf(next, along);
			const comes = talk && comersTo(voice, members, talk.people).includes(memberId);
			return watchedBy(all, memberId, comes ? talk.id : undefined).map((one) =>
				comes && one.id === talk.id && !one.along?.includes(memberId)
					? { ...one, along: [...(one.along ?? []), memberId] }
					: one
			);
		}, next.talks);
	if (JSON.stringify(talks) === JSON.stringify(voice.talks)) return voice;
	return talks ? withTalks(next, talks) : next;
}

/** A talk as someone outside it sees it. */
export interface TalkSeen {
	id: string;
	people: string[];
	since: number;
	/**
	 * Who watches it, told to the Storyteller and the spectators; to someone who asks to join, with
	 * those who'd come along with them.
	 */
	watching?: string[];
}

/** What a device is told of private talks. */
export interface TalksView {
	/** This person may start one, or be invited. */
	may?: true;
	/** This person, a spectator, may watch the talks in `others`. */
	mayWatch?: true;
	/** The one of them they watch. */
	watching?: string;
	/** They follow a player into theirs, and choose none themselves. */
	along?: true;
	/** The talk they are in, or wait in for an answer (no `since` yet). */
	mine?: {
		id: string;
		people: string[];
		since?: number;
		/** Who was asked and hasn't answered. */
		invited: string[];
		/** Who asks to be let in. */
		asking: string[];
		/** The spectators watching it. */
		watching?: string[];
		/** Those who come along with whoever was asked, or asks. */
		coming?: string[];
	};
	/** Talks they are invited to, oldest first, with who watches or comes along to watch. */
	invites?: { id: string; by: string; people: string[]; watching?: string[] }[];
	/** Talks they asked to join. */
	asked?: string[];
	/** Everyone else's talks, where the game shows them; always for the Storyteller and spectators. */
	others?: TalkSeen[];
}

/**
 * The private talks as `viewer` may know them. Where the game hides them, a player's phone is told
 * only of its own talk and its own invitations, so nothing on it can say that others are talking.
 */
export function talksView(
	voice: VoiceState,
	members: readonly VoiceMember[],
	viewer: string
): TalksView | undefined {
	const view: TalksView = {};
	if (mayTalk(voice, members, viewer)) view.may = true;
	const watches = mayWatch(voice, members, viewer);
	if (watches) {
		if (alongWith(members, viewer)) view.along = true;
		else view.mayWatch = true;
	}
	const talks = voice.talks ?? [];
	const mine = ownTalk(voice, viewer);
	if (mine) {
		const all = [...mine.people, ...mine.invited.map((one) => one.who), ...mine.asking];
		const coming = comersTo(voice, members, all).filter((id) => !mine.watching?.includes(id));
		view.mine = {
			id: mine.id,
			people: mine.people,
			...(mine.since === undefined ? {} : { since: mine.since }),
			invited: mine.invited.map((one) => one.who),
			asking: mine.asking,
			...(mine.watching && { watching: mine.watching }),
			...(coming.length && { coming })
		};
	}
	/** Who would watch `talk` with this person in it. */
	const withMe = ({ people, watching = [] }: VoiceTalk) => [
		...new Set([...watching, ...comersTo(voice, members, [...people, viewer])])
	];
	const invites = talks.flatMap((talk) => {
		const one = talk.invited.find((other) => other.who === viewer);
		if (!one) return [];
		const { id, people } = talk;
		const watching = withMe(talk);
		return [{ id, by: one.by, people, ...(watching.length && { watching }) }];
	});
	if (invites.length) view.invites = invites;
	const asked = talks.filter((talk) => talk.asking.includes(viewer)).map((talk) => talk.id);
	if (asked.length) view.asked = asked;
	const all = viewer === STORYTELLER || watches;
	if (all || talkRule(voice) === 'shown') {
		const others = talks.flatMap((talk) => {
			const { id, people, since } = talk;
			if (since === undefined || id === mine?.id) return [];
			const watching = all ? talk.watching : asked.includes(id) ? withMe(talk) : undefined;
			return [{ id, people, since, ...(watching?.length && { watching }) }];
		});
		if (others.length) view.others = others;
		const watched = watches && talkSeenBy(voice, viewer);
		if (watched) view.watching = watched.id;
	}
	return Object.keys(view).length ? view : undefined;
}

/** `view` with what `viewer` may know of the private talks. */
export function withTalksView(
	view: VoiceView,
	voice: VoiceState,
	members: readonly VoiceMember[],
	viewer: string
): VoiceView {
	const talks = talksView(voice, members, viewer);
	return talks ? { ...view, talks } : view;
}

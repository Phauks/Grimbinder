/**
 * The computers people offered a room for its call (plan M197; Trevor, 2026-12-26: "Control
 * should inevitably be on the users side", and "Requires consent of party if swapping to them").
 * Anyone can offer theirs and take it back at any time. The Storyteller picks one, or our
 * servers, and the call moves only once that computer's person agrees to this very move.
 */
import { peopleFor, type Lines } from './call-upload.ts';

/** A computer someone offered, as the room keeps it. */
export interface StoredComputer {
	id: string;
	/** Whose it is: a member's id, or the hash of the key the room is run with. */
	owner: string;
	/** The hash of the key its program connects with. */
	hash: string;
	/** Its program has connected with that key. */
	used?: true;
	/** `owner` runs the room, or did when they offered it. */
	host?: true;
	/** They no longer do: it goes at this time, unless they show that it is theirs (`takeOver`). */
	claim?: number;
}

export interface CallComputers {
	list: StoredComputer[];
	/** The one the call is on, or goes back to once it is there again. */
	picked?: string;
	/** The one whose person is asked now, and until when. */
	asked?: { id: string; until: number };
}

/** A person who hasn't answered in this long said no. */
export const ASK_MS = 60_000;
/** Whoever stops running the room has this long to join it as a player with their computer. */
export const CLAIM_MS = 60_000;
/** More than a full game with people watching would offer. */
export const MAX_COMPUTERS = 20;

export const NO_COMPUTERS: CallComputers = { list: [] };

export const computerOf = (all: CallComputers, owner: string): StoredComputer | undefined =>
	all.list.find((one) => one.owner === owner);

const without = <K extends 'picked' | 'asked'>(all: CallComputers, key: K): CallComputers => {
	const next = { ...all };
	delete next[key];
	return next;
};

const notAsked = (all: CallComputers, id?: string): CallComputers =>
	id === undefined || all.asked?.id === id ? without(all, 'asked') : all;

/**
 * `owner` offers their computer with a new key, in place of the one before. The call goes back to
 * it by itself only when its person runs the room; anyone else is asked again.
 */
export function offerComputer(all: CallComputers, computer: StoredComputer): CallComputers {
	const before = computerOf(all, computer.owner);
	const next = { ...computer, id: before?.id ?? computer.id };
	const others = all.list.filter((one) => one !== before);
	const oldest = others.find((one) => one.id !== all.picked);
	const kept = others.length < MAX_COMPUTERS ? others : others.filter((one) => one !== oldest);
	const list = [...kept, next];
	const settled = notAsked({ ...all, list }, next.id);
	return settled.picked === next.id && !next.host ? without(settled, 'picked') : settled;
}

/** A computer taken back: the call leaves it. */
export function dropComputer(all: CallComputers, id: string): CallComputers {
	const next = notAsked({ ...all, list: all.list.filter((one) => one.id !== id) }, id);
	return next.picked === id ? without(next, 'picked') : next;
}

/** The Storyteller (`owner`) picks a computer, or our servers with none. */
export function pickComputer(
	all: CallComputers,
	id: string | undefined,
	owner: string,
	now: number
): CallComputers {
	if (id === undefined) return without(notAsked(all), 'picked');
	const computer = all.list.find((one) => one.id === id);
	if (!computer) return all;
	if (all.picked === id) return notAsked(all);
	// Picking their own is their yes.
	if (computer.owner === owner) return { ...notAsked(all), picked: id };
	return { ...all, asked: { id, until: now + ASK_MS } };
}

/** A question nobody answered in time is over, and so is an offer nobody came back for. */
export function expire(all: CallComputers, now: number): CallComputers {
	const gone = all.list.filter(({ claim }) => claim !== undefined && now >= claim);
	const kept = gone.reduce((rest, { id }) => dropComputer(rest, id), all);
	return kept.asked && now >= kept.asked.until ? notAsked(kept) : kept;
}

/** When `expire` next has something to do. */
export const expiresAt = ({ list, asked }: CallComputers): number =>
	Math.min(asked?.until ?? Infinity, ...list.map(({ claim }) => claim ?? Infinity));

/** The call leaves computer `id`, which stays offered. */
const unpicked = (all: CallComputers, id: string): CallComputers => {
	const next = notAsked(all, id);
	return next.picked === id ? without(next, 'picked') : next;
};

/**
 * Someone else runs the room now, by the key `host`. The computer of whoever did is a player's
 * from here on, and people agreed to it as the Storyteller's, who knows who talks in private
 * anyway. So the call leaves it, and the new Storyteller can pick it again.
 */
export function newStoryteller(all: CallComputers, host: string, now: number): CallComputers {
	const left = (one: StoredComputer) => one.host && one.owner !== host && one.claim === undefined;
	const theirs = all.list.filter(left);
	if (!theirs.length) return all;
	const list = all.list.map((one) => (left(one) ? { ...one, claim: now + CLAIM_MS } : one));
	return theirs.reduce((rest, { id }) => unpicked(rest, id), { ...all, list });
}

/**
 * Whoever has the program's key (its `hash`) shows that the computer is theirs, as they do once
 * they no longer run the room (`runs`: as whoever does now). One they offered before as this
 * same person goes.
 */
export function takeOver(
	all: CallComputers,
	hash: string,
	owner: string,
	runs = false
): CallComputers {
	const computer = all.list.find((one) => one.hash === hash);
	if (!computer || computer.owner === owner) return all;
	const other = computerOf(all, owner);
	const left = other ? dropComputer(all, other.id) : all;
	const rest = computer.host ? unpicked(left, computer.id) : left;
	const theirs = { ...computer, owner, ...(runs && { host: true as const }) };
	if (!runs) delete theirs.host;
	delete theirs.claim;
	return {
		...rest,
		list: rest.list.map((one) => (one === computer ? theirs : one))
	};
}

/** The person asked answers; an answer nobody waits for any more changes nothing. */
export function answerPick(
	all: CallComputers,
	owner: string,
	yes: boolean,
	now: number
): CallComputers {
	const { asked } = all;
	if (!asked || computerOf(all, owner)?.id !== asked.id) return all;
	const next = notAsked(all);
	return yes && now < asked.until ? { ...next, picked: asked.id } : next;
}

/** A computer as everyone in the room sees it. */
export interface OfferedComputer {
	id: string;
	/** Whose it is, by their id in the call; left out for someone who isn't in the room now. */
	by?: string;
	/** How many people its upload carries; left out until it was tested, 0 when that failed. */
	fits?: Record<Lines, number>;
	/** The call goes back to it once it is connected again. */
	away?: true;
}

/** What each device hears of where the call can run, for Servers in the Call view. */
export interface CallServers {
	computers: OfferedComputer[];
	/** The one that carries the call now; our servers do when left out. */
	at?: string;
	/** The one whose person hasn't answered yet. */
	asked?: string;
	/**
	 * This device's person offered this one; `up` is what it can send, in Mbps, and `near` how
	 * many in the call are on its own network or on it, so they take none of that.
	 */
	mine?: { id: string; up?: number; near?: number };
}

/** What a connected computer said of itself: its upload in Mbps, and who takes none of it. */
export interface Reach {
	up?: number;
	near?: number;
}

const fitsIn = ({ up = 0, near = 0 }: Reach): Record<Lines, number> => {
	// Not known: nothing is said of the people near it either.
	const people = (lines: Lines) => (up ? peopleFor(up, lines, near) : 0);
	return { 480: people(480), 720: people(720), 1080: people(1080) };
};

/** `connected`: the computers connected now, by id. */
export function serversFor(
	all: CallComputers,
	connected: ReadonlyMap<string, Reach>,
	at: string | undefined,
	{ owner, speakerOf }: { owner?: string; speakerOf: (owner: string) => string | undefined }
): CallServers {
	const shown = all.list.filter(({ id }) => connected.has(id) || id === all.picked);
	const own = owner === undefined ? undefined : computerOf(all, owner);
	const mine = own && connected.has(own.id) ? own : undefined;
	const { up: upload, near } = (mine && connected.get(mine.id)) ?? {};
	return {
		computers: shown.map(({ id, owner: whose }) => {
			const by = speakerOf(whose);
			const reach = connected.get(id);
			return {
				id,
				...(by !== undefined && { by }),
				...(reach?.up !== undefined && { fits: fitsIn(reach) }),
				...(!connected.has(id) && { away: true as const })
			};
		}),
		...(at !== undefined && { at }),
		...(all.asked && { asked: all.asked.id }),
		...(mine && {
			mine: { id: mine.id, ...(upload !== undefined && { up: upload }), ...(near && { near }) }
		})
	};
}

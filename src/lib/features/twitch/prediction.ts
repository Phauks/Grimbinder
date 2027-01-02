/**
 * Who wins this game, as a Twitch prediction (plan M227): it opens on the game's first day, Twitch
 * closes it to new bets a while later, and it is settled when the Storyteller ends the game. One
 * that is never settled Twitch gives back by itself after a day
 * (https://dev.twitch.tv/docs/api/predictions/). Kept on the device, so a reload doesn't lose it.
 */
import { readParsed, writeStored } from '#lib/ui/stored.ts';
import { twitch } from './twitch-account.svelte.ts';

const STORE_KEY = 'grim-games:twitch-prediction:v1';
/** How long viewers may join in, in seconds. */
const OPEN_S = 600;
/** Twitch's longest names for a prediction and for each of its outcomes. */
const LONGEST_TITLE = 45;
const LONGEST_OUTCOME = 25;

interface Running {
	/** The room the game is in. */
	room: string;
	id: string;
	/** Twitch's id for each team's win. */
	outcomes: Record<string, string>;
	/** The seats it names a person for. */
	named: string[];
}

/** Who or what may win, as viewers read it; `person` when that is someone's own name. */
export interface Outcome {
	id: string;
	name: string;
	person?: boolean;
}

const parse = (raw: unknown): Running | undefined => {
	const { room, id, outcomes, named } = (raw ?? {}) as Partial<Running>;
	return typeof room === 'string' &&
		typeof id === 'string' &&
		outcomes &&
		typeof outcomes === 'object' &&
		Array.isArray(named)
		? { room, id, outcomes, named }
		: undefined;
};

const end = (id: string, winning?: string) =>
	twitch.ask('PATCH', 'predictions', (broadcaster_id) => ({
		broadcaster_id,
		id,
		status: winning ? 'RESOLVED' : 'CANCELED',
		...(winning && { winning_outcome_id: winning })
	}));

/**
 * The one Twitch is being asked for. What ends a prediction waits for it: until Twitch has
 * answered there is nothing on the device to end.
 */
let opening: Promise<void> | undefined;

async function ask(room: string, title: string, teams: readonly Outcome[]): Promise<void> {
	const last = readParsed(STORE_KEY, parse);
	writeStored(STORE_KEY, undefined);
	if (last) await end(last.id);
	const reply = await twitch.ask('POST', 'predictions', (broadcaster_id) => ({
		broadcaster_id,
		title: title.slice(0, LONGEST_TITLE),
		outcomes: teams.map(({ name }) => ({ title: name.slice(0, LONGEST_OUTCOME) })),
		prediction_window: OPEN_S
	}));
	if (!reply?.ok) throw new Error(`Twitch: ${reply?.status}`);
	const { data } = (await reply.json()) as {
		data?: { id: string; outcomes: { id: string }[] }[];
	};
	const made = data?.[0];
	if (!made) return;
	// Twitch answers with the outcomes in the order it was sent them.
	const outcomes = Object.fromEntries(teams.map(({ id }, i) => [id, made.outcomes[i].id]));
	const named = teams.filter(({ person }) => person).map(({ id }) => id);
	writeStored(STORE_KEY, { room, id: made.id, outcomes, named } satisfies Running);
}

export const prediction = {
	runs: (room: string): boolean => readParsed(STORE_KEY, parse)?.room === room,

	/** Opens one on which of `teams` wins, in place of any left from another game. */
	async open(room: string, title: string, teams: readonly Outcome[]): Promise<void> {
		const before = opening;
		const asked = (async () => {
			await before;
			await ask(room, title, teams);
		})();
		const answered = asked.catch(() => undefined);
		opening = answered;
		try {
			await asked;
		} finally {
			if (opening === answered) opening = undefined;
		}
	},

	/** Gives everyone's points back and forgets it: the streamer disconnects. */
	async cancel(): Promise<void> {
		if (opening) await opening;
		const now = readParsed(STORE_KEY, parse);
		writeStored(STORE_KEY, undefined);
		if (now) await end(now.id);
	},

	/** Settles the room's: everyone's points go back when nobody is said to have won. */
	async settle(room: string, winner: string | undefined): Promise<void> {
		if (opening) await opening;
		const now = readParsed(STORE_KEY, parse);
		if (now?.room !== room) return;
		writeStored(STORE_KEY, undefined);
		await end(now.id, winner && now.outcomes[winner]);
	},

	/**
	 * Cancels the room's once someone it names isn't among `named` any more, as they took their yes
	 * back: Twitch can't take a name off one.
	 */
	async keepNamed(room: string, named: readonly string[]): Promise<void> {
		if (opening) await opening;
		const now = readParsed(STORE_KEY, parse);
		if (now?.room === room && !now.named.every((id) => named.includes(id)))
			await prediction.settle(room, undefined);
	}
};

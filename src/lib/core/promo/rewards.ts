/**
 * What a code an admin hands out can give (plan M216; Trevor, 2026-12-27: "Other things can come
 * from promo codes. So it may be a variety of different things. Make sure the whole process can
 * be customized"). Each kind is one entry here, one in the server's `GIVE`
 * (worker/promo/give.ts) and one in the app's `REWARD_FORMS`; nothing else names them.
 */
import { isObject } from '#lib/core/data/validate.ts';
import { parseMarkWord } from '#lib/core/profile/plan-mark.ts';
import { monthsAfter } from '#lib/core/payments/refunds.ts';
import { normaliseGroupCode } from '#lib/core/protocol/groups/groups-protocol.ts';
import { parseSchedulePath, schedulePath } from '#lib/core/schedule/schedule.ts';
import { isItemId } from '#lib/core/workshop/item-id.ts';
import { plainText } from '#lib/core/workshop/plain-text.ts';
import { looksLikeRole } from './role-words.ts';

export const LENGTH_UNITS = ['day', 'week', 'month'] as const;
export type LengthUnit = (typeof LENGTH_UNITS)[number];
/** How long something lasts, or the moment it ends; null for good. */
export type RewardLength = { n: number; unit: LengthUnit } | { until: number } | null;

/** Pro from a code that hasn't started: `opens` when it waits for the day Pro opens. */
export interface WaitingPromo {
	length: RewardLength;
	opens: boolean;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_LENGTH = 100;

/** When it ends, from `now`: with a day, so nobody loses the hours before they used the code. */
export function lengthEnds(length: RewardLength, now: number): number | null {
	if (!length) return null;
	if ('until' in length) return length.until;
	const { n, unit } = length;
	const end = unit === 'month' ? monthsAfter(now, n) : now + n * (unit === 'week' ? 7 : 1) * DAY_MS;
	return Math.ceil(end / DAY_MS) * DAY_MS;
}

export type Reward =
	| {
			kind: 'pro';
			length: RewardLength;
			/** `open`: on the day Pro opens to everyone, or when used if that is later. */
			starts: 'open' | 'used';
			/** Someone who has Pro already gets it after that ends, or can't use the code. */
			had: 'after' | 'refuse';
	  }
	/** A word by their name, which they choose to show (core/profile/plan-mark.ts). */
	| { kind: 'mark'; word: string; length: RewardLength }
	/** Put in their Library by the device they use the code on. */
	| { kind: 'items'; items: { id: string; name: string }[] }
	/** A group the admin who made the code owns, so nobody waits to be let in. */
	| { kind: 'group'; code: string; name: string }
	/** A game that admin posted or hosts. */
	| { kind: 'game'; id: string; name: string; at: number }
	| { kind: 'storage'; gb: number; length: RewardLength }
	/** Anything else, in an admin's words, which an admin ticks off once it is handed over. */
	| { kind: 'other'; text: string; how: string };
export type RewardKind = Reward['kind'];

export const REWARD_KINDS = [
	'pro',
	'mark',
	'items',
	'group',
	'game',
	'storage',
	'other'
] as const satisfies readonly RewardKind[];

/** Kinds a code can give more than one of. */
export const canRepeat = (kind: RewardKind): boolean =>
	kind === 'group' || kind === 'game' || kind === 'other';

export const MAX_REWARDS = 8;
export const MAX_REWARD_ITEMS = 10;
export const STORAGE_GB = [1, 2, 5, 10, 25] as const;
export const MAX_REWARD_TEXT = 80;

/** The name of an item, group or game: the server looks it up, so what is sent doesn't matter. */
const nameIn = (raw: unknown): string => plainText(raw, 200) ?? '';
const isGameId = (raw: unknown): raw is string =>
	typeof raw === 'string' && parseSchedulePath(schedulePath(raw))?.id === raw;

/** Undefined when it isn't one. */
export function readLength(raw: unknown): RewardLength | undefined {
	if (raw === null) return null;
	if (!isObject(raw)) return undefined;
	if (raw.until !== undefined) {
		const { until } = raw;
		return typeof until === 'number' && Number.isSafeInteger(until) && until > 0
			? { until }
			: undefined;
	}
	const unit = LENGTH_UNITS.find((each) => each === raw.unit);
	const n = raw.n;
	if (!unit || typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > MAX_LENGTH)
		return undefined;
	return { n, unit };
}

const READ: { [K in RewardKind]: (raw: Record<string, unknown>) => Reward | undefined } = {
	pro: ({ length: rawLength, starts, had }) => {
		const length = readLength(rawLength);
		if (length === undefined) return undefined;
		return {
			kind: 'pro',
			length,
			starts: starts === 'used' ? 'used' : 'open',
			had: had === 'refuse' ? 'refuse' : 'after'
		};
	},
	mark: ({ word: raw, length: rawLength }) => {
		const word = parseMarkWord(raw);
		const length = readLength(rawLength);
		if (!word || looksLikeRole(word)) return undefined;
		return length !== undefined ? { kind: 'mark', word, length } : undefined;
	},
	items: ({ items: raw }) => {
		if (!Array.isArray(raw) || !raw.length || raw.length > MAX_REWARD_ITEMS) return undefined;
		const items = raw.flatMap((each: unknown) =>
			isObject(each) && isItemId(each.id) ? [{ id: each.id, name: nameIn(each.name) }] : []
		);
		return items.length === raw.length ? { kind: 'items', items } : undefined;
	},
	group: ({ code: raw, name }) => {
		const code = normaliseGroupCode(raw);
		return code ? { kind: 'group', code, name: nameIn(name) } : undefined;
	},
	game: ({ id, name, at }) =>
		isGameId(id)
			? {
					kind: 'game',
					id,
					name: nameIn(name),
					at: typeof at === 'number' && Number.isFinite(at) ? at : 0
				}
			: undefined,
	storage: ({ gb: raw, length: rawLength }) => {
		const gb = STORAGE_GB.find((each) => each === raw);
		const length = readLength(rawLength);
		return gb && length !== undefined ? { kind: 'storage', gb, length } : undefined;
	},
	other: ({ text: raw, how }) => {
		const text = plainText(raw, MAX_REWARD_TEXT);
		return text ? { kind: 'other', text, how: plainText(how, MAX_REWARD_TEXT) ?? '' } : undefined;
	}
};

/** The rewards of a code, or undefined unless every one is sound. */
export function readRewards(raw: unknown): Reward[] | undefined {
	if (!Array.isArray(raw) || !raw.length || raw.length > MAX_REWARDS) return undefined;
	const rewards: Reward[] = [];
	for (const each of raw as unknown[]) {
		const kind = isObject(each) && REWARD_KINDS.find((known) => known === each.kind);
		const reward = kind && READ[kind](each as Record<string, unknown>);
		if (!reward) return undefined;
		if (!canRepeat(reward.kind) && rewards.some(({ kind }) => kind === reward.kind))
			return undefined;
		rewards.push(reward);
	}
	return rewards;
}

/** A reward as anyone with the code sees it: a group's own code lets people ask to join it. */
export type ShownReward = Exclude<Reward, { kind: 'group' }> | { kind: 'group'; name: string };
export const shownReward = (reward: Reward): ShownReward =>
	reward.kind === 'group' ? { kind: 'group', name: reward.name } : reward;

/** What became of one reward for someone who used the code. */
export type RewardResult =
	/** Theirs; `until` when it ends by itself. */
	| { state: 'done'; until?: number | null }
	/** Pro that starts later. */
	| { state: 'waits' }
	/** For an admin to hand over (`Something else`). */
	| { state: 'collect' }
	/** The group or game was full, or gone. */
	| { state: 'full' }
	| { state: 'gone' }
	/** A game they are now on the waiting list of. */
	| { state: 'waiting-list' }
	/** The game is public, for people 18 or over. */
	| { state: 'age' }
	/** The group has rules to read first: its code, to ask to join with. */
	| { state: 'rules'; code: string }
	/** They are in as many groups as one account may be; using the code again tries it again. */
	| { state: 'too-many' }
	/** It couldn't be given yet, so using the code again tries it again. */
	| { state: 'failed' };

/** Whether using the code again may still give it. */
export const triesAgain = (result: RewardResult | null): boolean =>
	result?.state === 'failed' || result?.state === 'too-many';

/**
 * A draft (assignment kind `draft`, Sushi Buffet): seat by seat, the player is offered a few
 * characters from the pool and keeps one. Refusing an offer brings the next, smaller one
 * (3 → 2 → 1); the last offer can't be refused. Characters not kept are discarded, or go
 * back in the pool when `recycleUnchosen` is set. Only types with an open slot are offered,
 * so every pick fits the setup counts. Rules: https://grimbits.com/draft-buffet/.
 *
 * Credit: the draft's rules and options (setup changes as drafted, needed characters, jinxed
 * pairs, Ivory draft, Don't mix types, the Drunk pick, redrafts) follow Grimbits' Sushi Buffet
 * Draft tool, https://grimbits.com/draft-buffet/, by its described behaviour; none of its code
 * was read or copied. Its 3 → 1 mulligan isn't offered (Trevor, 2026-10-26).
 *
 * The slots start as the setup counts for the player count. With `modifiers` on (the mode's
 * setup modifiers `as-chosen`), a drafted character's setup modifier (its `setupModifier`
 * rule) changes the slots still open, as Grimbits' tool does (Trevor, 2026-10-26: "modifiers
 * are made dynamically for outsider count"): a fixed change (the Baron's +2 Outsiders) applies
 * at once, and a choice (the Godfather's −1 or +1, the Xaan's any number) is asked of the
 * Storyteller before the next offer. Once a count has been set by an "any number" change, a
 * later fixed change is asked too (apply or keep). Without `modifiers` the counts never change
 * (Trevor, 2026-10-19: "There is no automatic changes of the count of players").
 *
 * With `modifiers` on, a character that needs another in play (its `setupModifier` `requires`:
 * the Choirboy needs the King, the Huntsman the Damsel) gets it, as Grimbits' tool does: the
 * next seat to draft is offered only that character and can't refuse it, told which character
 * in play put it there (unless `dealsRequired` is off: Grimbits' "Don't force a King when
 * Choirboy is drafted"). A Townsfolk seat makes room for it when its type has none open (the
 * Damsel, https://wiki.bloodontheclocktower.com/Huntsman). It is not forced when it is already
 * drafted, or when no seat can take it.
 *
 * Jinxed pairs (`jinxes`, the Storyteller's choice on New game, as in Grimbits' tool): with
 * `allow` (the default: Trevor, 2026-10-26, "just because a character is jinxed doesn't mean
 * that it cannot be on the script"), jinxes don't matter; with `block`, a character jinxed with
 * one already drafted is not offered, unless nothing else can fill the open seats; with
 * `reduce`, it is half as likely to be offered. A jinxed pair in play puts the Djinn in play
 * (https://wiki.bloodontheclocktower.com/Djinn), and some pairs can't both be in play at all
 * (https://wiki.bloodontheclocktower.com/Heretic#Related_Jinxes).
 *
 * Ivory draft (`ivory`, the Storyteller's choice on New game, as in Grimbits' tool): at most
 * one character that can make an extra evil player (its `makesExtraEvil` rule, the kind the
 * Spirit of Ivory limits: https://wiki.bloodontheclocktower.com/Spirit_of_Ivory) is drafted;
 * once one is, the others aren't offered, unless nothing else can fill the open seats.
 *
 * Redraft (Grimbits' tool): the Storyteller lets the last player draft again, optionally naming
 * the character type. The draft goes back to just before that pick, with the character they
 * kept set aside, so any setup change it made is undone too.
 *
 * A hidden choice (Grimbits' tool, for the Atheist): with `modifiers` on, a drafted character
 * whose rules name a hidden character it may really be (`orHiddenAs`: the Atheist's Drunk,
 * https://wiki.bloodontheclocktower.com/Drunk) asks the Storyteller first, before its setup
 * change. Choosing the hidden character records that seat as it (the player thinks they are
 * the character they drafted) and skips the setup change; keeping it applies the change. Only
 * hidden characters in `config.hidden` (those on the script) are asked about, each once.
 *
 * A gained ability (Grimbits' tool, for the Alchemist): with `modifiers` on, a drafted character
 * whose player has a not-in-play character's ability (`gainsAbilityOf`: the Alchemist's Minion,
 * https://wiki.bloodontheclocktower.com/Alchemist) asks the Storyteller which, among those of
 * that type whose setup change would apply (the Baron's +2 Outsiders), or Later. A chosen
 * character leaves the pool, so it stays out of play, and its setup change applies.
 *
 * Hidden characters reserved at the start (the Marionette) and players turned into another type
 * (the Kazali's, the Lord of Typhon's, Lil' Monsta's Minions) are worked out in `draft-seats.ts`.
 *
 * Most players are one character (Legion, https://wiki.bloodontheclocktower.com/Legion): with
 * `modifiers` on, a drafted character whose setup change sets its own type to "most" players and
 * that may repeat (TPI's `bag-duplicate`) fills that type's other seats with copies of itself, so
 * no other character of its type is offered. The Storyteller picks the count among "most"
 * (more than half, leaving at least one other player); each copy goes to a seat still to draft
 * at random, which is offered only it and can't refuse it.
 *
 * A setup change that can't apply (Trevor, 2026-11-16): a character whose change can't be made
 * with the seats left (a Summoner's "No Demon" once a Demon is drafted, a Baron's +2 Outsiders
 * with one seat left to turn) is not offered, unless nothing else can fill the open seats; drafted
 * anyway, the Storyteller is asked with what can be done, or drafts again.
 *
 * The state is plain data so it can be saved on the device and resumed.
 */
import type { Character, CharacterId } from '#lib/core/data/types.ts';
import { type TypeCounts } from '#lib/core/rules/setup/distribution.ts';
import type { SeatedType } from '#lib/core/data/types.ts';
import { setupModifierFor } from '#lib/core/rules/setup/setup-modifiers.ts';
import { canDuplicate } from '#lib/core/rules/setup/bag-characters.ts';
import { type CountOp } from '#lib/core/data/parts/setup-modifier.ts';
import type { TurnsPlayersInto } from '#lib/core/data/parts/turns-players-into.ts';
import { keptForNeighbours, rulesFor, type ReservedHidden } from './draft-seats.ts';
import {
	applyTotal,
	canApply,
	draftTotal,
	fits,
	fixedFirst,
	seatsLeft,
	totalsFor,
	wantedTotals
} from './draft-counts.ts';

export { seatsLeft } from './draft-counts.ts';

export {
	conversions,
	draftedTurned,
	reservedHidden,
	reservedSeats,
	turnableSeats,
	turnOffer,
	turnOptions,
	type Conversion,
	type ReservedHidden
} from './draft-seats.ts';

export interface DraftConfig {
	offers: readonly number[];
	recycleUnchosen: boolean;
	oneTypePerOffer: boolean;
	/** Drafted characters' setup modifiers change the open slots (mode part `as-chosen`). */
	modifiers?: boolean;
	/** How a character jinxed with one already drafted is offered; left out, as `allow`. */
	jinxes?: JinxedPairs;
	/** Ivory draft: at most one character that makes an extra evil player. */
	ivory?: boolean;
	/** With `modifiers`, deal a character another needs in play; left out, on. */
	dealsRequired?: boolean;
	/** Hidden characters on the script a drafted character may really be (`orHiddenAs`). */
	hidden?: CharacterId[];
	/** A hidden character that keeps a seat of its type out of the draft (the Marionette). */
	reserve?: ReservedHidden;
}

/** The Storyteller chooses which ability of `options` the last pick has, or none yet. */
export interface AbilityChoice {
	characterId: CharacterId;
	options: CharacterId[];
}

/** The Storyteller chooses whether the last pick is really `hidden`, thinking it is the pick. */
export interface HiddenChoice {
	characterId: CharacterId;
	hidden: CharacterId;
}

export const JINXED_PAIRS = ['allow', 'reduce', 'block'] as const;
export type JinxedPairs = (typeof JINXED_PAIRS)[number];

/**
 * A count the Storyteller chooses because of a drafted character: how many of `type` the game
 * has in all, one of `options` (lowest first). `current` is the count now, kept by "Skip".
 */
export interface DraftAsk {
	characterId: CharacterId;
	type: SeatedType;
	options: number[];
	current: number;
}

/** A drafted character's setup change not applied yet. */
export interface PendingChange {
	characterId: CharacterId;
	op: CountOp;
	/** Its seats are kept for players turned beside the character (`keptForNeighbours`). */
	line?: boolean;
}

export interface DraftState {
	config: DraftConfig;
	/** Slots still open, by type. */
	slots: TypeCounts;
	/** Characters that can still be offered, in pool order. */
	pool: CharacterId[];
	types: Record<CharacterId, SeatedType>;
	discarded: CharacterId[];
	/** Kept characters in seat order. */
	picks: CharacterId[];
	/** The current offer; empty once the draft is done. */
	offer: CharacterId[];
	/** Which of `config.offers` the current offer is. */
	offerIndex: number;
	/** Each pool character's setup changes, when `config.modifiers` is on. */
	modifiers?: Record<CharacterId, readonly CountOp[]>;
	/** Setup changes still to apply, in order; the first may wait on `ask`. */
	pending?: PendingChange[];
	/** The count the Storyteller has to choose now; no offer is made until they do. */
	ask?: DraftAsk;
	/** An "any number" change has set the Outsider count. */
	countSet?: boolean;
	/** The character each pool character needs in play (the Choirboy's King). */
	requires?: Record<CharacterId, CharacterId>;
	/** Characters still to deal because another needs them, in order. */
	forced?: ForcedPick[];
	/** The character in play that put the current offer's only character there. */
	forcedBy?: CharacterId;
	/** Each pool character's jinxed partners in the pool, unless `config.jinxes` is `allow`. */
	jinxed?: Record<CharacterId, CharacterId[]>;
	/** The pool characters that make an extra evil player, when `config.ivory` is on. */
	extraEvil?: CharacterId[];
	/** The draft as it was before the last pick, for a redraft. */
	previous?: Omit<DraftState, 'previous'>;
	/** A redraft's character type: this seat's offers are of it while it has open seats. */
	onlyType?: SeatedType;
	/** Each pool character's hidden character it may really be, when `config.modifiers` is on. */
	orHidden?: Record<CharacterId, CharacterId>;
	/** The hidden choice the Storyteller makes now; no offer is made until they do. */
	choice?: HiddenChoice;
	/** Seats (by pick index) that are really a hidden character, thinking they are their pick. */
	hiddenSeats?: Record<number, CharacterId>;
	/** Each pool character whose player gains a not-in-play ability of a type (`gainsAbilityOf`). */
	gains?: Record<CharacterId, SeatedType>;
	/** The gained ability the Storyteller chooses now; no offer is made until they do. */
	ability?: AbilityChoice;
	/** Seats (by pick index) with a gained character's ability, chosen in the draft. */
	abilities?: Record<number, CharacterId>;
	/** The character in play that turned this seat's player into the type it is offered. */
	turnedBy?: CharacterId;
	/** Characters drafted and in play but dealt to no one (Lil' Monsta). */
	undealt?: CharacterId[];
	/** Each pool character that turns players into a type, with the type's usual count. */
	turns?: Record<CharacterId, TurnsPlayersInto & { usual: number }>;
	/** `config.reserve` kept its seat out of the draft (there was one of its type to keep). */
	reserved?: boolean;
	/** More seats `config.reserve` kept, turned at the end (the Marionette's third Minion). */
	reservedExtra?: number;
	/** Pool characters that may repeat (Legion), when `config.modifiers` is on. */
	repeats?: CharacterId[];
	/** Types whose open seats only copies of a drafted character fill (Legion's Demons). */
	copies?: Partial<Record<SeatedType, CharacterId>>;
	/** Seats a drafted character keeps for players turned beside it (the Lord of Typhon's line). */
	line?: number;
}

/** A character dealt to the next seat because `by` needs it in play. */
export interface ForcedPick {
	id: CharacterId;
	by: CharacterId;
}

type Random = () => number;

const makesExtraEvil = (c: Character) => rulesFor(c)?.makesExtraEvil === true;

export function startDraft(
	config: DraftConfig,
	counts: TypeCounts,
	pool: readonly Character[],
	random: Random,
	jinxes: readonly { characters: readonly [CharacterId, CharacterId] }[] = []
): DraftState {
	// The characters of the game's dealt types, the ones `counts` has.
	const seated = pool.filter((c) => c.type in counts);
	const modifiers = config.modifiers
		? Object.fromEntries(
				seated.flatMap((c) => {
					const ops = setupModifierFor(c)?.ops ?? [];
					return ops.length > 0 ? [[c.id, fixedFirst(ops)]] : [];
				})
			)
		: undefined;
	const ids = new Set(seated.map((c) => c.id));
	const requires =
		config.modifiers && config.dealsRequired !== false
			? Object.fromEntries(
					seated.flatMap((c) => {
						const needs = setupModifierFor(c)?.requires;
						return needs && ids.has(needs) ? [[c.id, needs]] : [];
					})
				)
			: {};
	const jinxed: Record<CharacterId, CharacterId[]> = {};
	if ((config.jinxes ?? 'allow') !== 'allow') {
		for (const {
			characters: [a, b]
		} of jinxes) {
			if (a === b || !ids.has(a) || !ids.has(b)) continue;
			(jinxed[a] ??= []).push(b);
			(jinxed[b] ??= []).push(a);
		}
	}
	const extraEvil = config.ivory ? seated.filter(makesExtraEvil).map((c) => c.id) : [];
	const hidden = new Set(config.hidden ?? []);
	const orHidden: Record<CharacterId, CharacterId> = config.modifiers
		? Object.fromEntries(
				seated.flatMap((c) => {
					const as = rulesFor(c)?.orHiddenAs;
					return as && hidden.has(as) ? [[c.id, as]] : [];
				})
			)
		: {};
	const gains: Record<CharacterId, SeatedType> = config.modifiers
		? Object.fromEntries(
				seated.flatMap((c) => {
					const type = rulesFor(c)?.gainsAbilityOf;
					return type ? [[c.id, type]] : [];
				})
			)
		: {};
	const turns: NonNullable<DraftState['turns']> = config.modifiers
		? Object.fromEntries(
				seated.flatMap((c) => {
					const into = rulesFor(c)?.turnsPlayersInto;
					return into ? [[c.id, { ...into, usual: counts[into.type] }]] : [];
				})
			)
		: {};
	const reserved = config.reserve !== undefined && counts[config.reserve.type] > 0;
	// With as many of its type as its rules say (3 Minions), one more seat is kept and turned later.
	const alsoAt = config.reserve?.alsoAt;
	const reservedExtra =
		reserved && config.reserve && alsoAt !== undefined && counts[config.reserve.type] >= alsoAt
			? 1
			: 0;
	const kept = reserved ? 1 + reservedExtra : 0;
	const slots =
		reserved && config.reserve
			? {
					...counts,
					[config.reserve.type]: counts[config.reserve.type] - kept,
					townsfolk: counts.townsfolk + kept
				}
			: { ...counts };
	const repeats = config.modifiers
		? seated.filter((c) => canDuplicate(c, [])).map((c) => c.id)
		: [];
	const state: DraftState = {
		config,
		slots,
		pool: seated.map((c) => c.id),
		types: Object.fromEntries(seated.map((c) => [c.id, c.type as SeatedType])),
		discarded: [],
		picks: [],
		offer: [],
		offerIndex: 0,
		...(modifiers ? { modifiers } : {}),
		...(Object.keys(requires).length > 0 ? { requires } : {}),
		...(Object.keys(jinxed).length > 0 ? { jinxed } : {}),
		...(extraEvil.length > 0 ? { extraEvil } : {}),
		...(Object.keys(orHidden).length > 0 ? { orHidden } : {}),
		...(Object.keys(gains).length > 0 ? { gains } : {}),
		...(Object.keys(turns).length > 0 ? { turns } : {}),
		...(reserved ? { reserved } : {}),
		...(reservedExtra > 0 ? { reservedExtra } : {}),
		...(repeats.length > 0 ? { repeats } : {})
	};
	return withOffer(state, config.offers[0] ?? 1, random);
}

export function canRefuse(state: DraftState): boolean {
	return state.offer.length > 0 && state.offerIndex < state.config.offers.length - 1;
}

/** The player refuses the offer and gets the next, smaller one. */
export function refuseOffer(state: DraftState, random: Random): DraftState {
	if (!canRefuse(state)) return state;
	const next = setAside(state, state.offer);
	const offerIndex = state.offerIndex + 1;
	const after = { ...next, offerIndex };
	return withOffer(after, state.config.offers[offerIndex], random);
}

/** The player keeps `id` from the offer; the next seat gets a fresh offer. */
export function takeOffer(state: DraftState, id: CharacterId, random: Random): DraftState {
	if (!state.offer.includes(id)) return state;
	const type = state.types[id];
	// A copy of a drafted character (Legion): its setup change was made with the first.
	const copy = state.picks.includes(id);
	const previous: DraftState = { ...state };
	delete previous.previous;
	let next = setAside(
		state,
		state.offer.filter((x) => x !== id)
	);
	next = {
		...next,
		pool: next.pool.filter((x) => x !== id),
		picks: [...state.picks, id],
		slots: { ...next.slots, [type]: next.slots[type] - 1 },
		offerIndex: 0,
		previous
	};
	delete next.forcedBy;
	delete next.onlyType;
	delete next.turnedBy;
	if (copy) return nextOffer(next, random);
	const turns = next.turns?.[id];
	if (turns?.players === 'drafter') {
		// Not dealt: the player drafts again, of the type it turns them into.
		next = {
			...next,
			picks: state.picks,
			slots: { ...next.slots, [type]: next.slots[type] + 1 },
			undealt: [...(next.undealt ?? []), id],
			onlyType: turns.type,
			turnedBy: id
		};
		delete next.previous;
		return applyChanges(next, [id], random);
	}
	next = forceRequired(next, id);
	const hidden = next.orHidden?.[id];
	if (hidden && !Object.values(next.hiddenSeats ?? {}).includes(hidden))
		return { ...next, choice: { characterId: id, hidden }, offer: [] };
	return askAbility(next, id, random);
}

/**
 * The kept character's gained ability, asked when a character of its type would change setup
 * (the Baron for an Alchemist); else its own setup changes.
 */
function askAbility(state: DraftState, id: CharacterId, random: Random): DraftState {
	const type = state.gains?.[id];
	const options = type
		? state.pool.filter((x) => state.types[x] === type && (state.modifiers?.[x]?.length ?? 0) > 0)
		: [];
	if (options.length > 0) return { ...state, ability: { characterId: id, options }, offer: [] };
	return applyChanges(state, [id], random);
}

/**
 * The Storyteller's choice of the last pick's gained ability: `chosen` leaves the pool, so it
 * stays out of play, and its setup change applies; none (Later) changes nothing now.
 */
export function answerAbility(
	state: DraftState,
	chosen: CharacterId | undefined,
	random: Random
): DraftState {
	const ability = state.ability;
	if (!ability || (chosen !== undefined && !ability.options.includes(chosen))) return state;
	let next: DraftState = { ...state };
	delete next.ability;
	if (chosen === undefined) return applyChanges(next, [ability.characterId], random);
	const seat = next.picks.lastIndexOf(ability.characterId);
	next = {
		...next,
		pool: next.pool.filter((x) => x !== chosen),
		abilities: { ...(next.abilities ?? {}), [seat]: chosen }
	};
	return applyChanges(next, [ability.characterId, chosen], random);
}

/**
 * Queues the setup changes of `ids` (the kept character, and any ability it gained); asks the
 * Storyteller or makes the next offer.
 */
function applyChanges(state: DraftState, ids: readonly CharacterId[], random: Random): DraftState {
	let next = state;
	const changes = ids.flatMap((id) => [
		...(next.modifiers?.[id] ?? []).map((op) => ({ characterId: id, op })),
		...keptForNeighbours(next, id)
	]);
	if (changes.length > 0) {
		next = advance({ ...next, pending: [...(next.pending ?? []), ...changes] });
		if (next.ask) return { ...next, offer: [] };
	}
	return nextOffer(next, random);
}

/**
 * The Storyteller's hidden choice: the last player is really the hidden character (thinking
 * they are their pick), so its setup change is skipped, or is the character they drafted.
 */
export function answerHidden(state: DraftState, isHidden: boolean, random: Random): DraftState {
	const choice = state.choice;
	if (!choice) return state;
	const next: DraftState = { ...state };
	delete next.choice;
	if (!isHidden) return askAbility(next, choice.characterId, random);
	const seat = next.picks.lastIndexOf(choice.characterId);
	return nextOffer(
		{ ...next, hiddenSeats: { ...(next.hiddenSeats ?? {}), [seat]: choice.hidden } },
		random
	);
}

/** The Storyteller chooses the count `ask` is about; a `total` not on offer is ignored. */
export function answerAsk(state: DraftState, total: number, random: Random): DraftState {
	const ask = state.ask;
	if (!ask || (total !== ask.current && !ask.options.includes(total))) return state;
	const [change, ...rest] = state.pending ?? [];
	let next: DraftState = { ...applyTotal(state, change, ask.type, total), pending: rest };
	delete next.ask;
	if (change?.op.kind === 'any' && change.op.type === 'outsider') next.countSet = true;
	next = advance(next);
	if (next.ask) return { ...next, offer: [] };
	return nextOffer(next, random);
}

/**
 * The next seat's offer: the first character still to be forced, which can't be refused, or
 * else a fresh offer. A forced character whose type no longer has an open seat is dropped.
 */
/**
 * Whether the last pick can be drafted again; also while its setup change waits on the
 * Storyteller, so a Legion can be rejected (Grimbits: the player picks again).
 */
export const canRedraft = (state: DraftState) => state.previous !== undefined;

/**
 * The last player drafts again: the draft as it was before their pick, the character they kept
 * set aside, and a fresh offer, of `type` only when given.
 */
export function redraft(
	state: DraftState,
	type: SeatedType | undefined,
	random: Random
): DraftState {
	const back = state.previous;
	const kept = state.picks.at(-1);
	if (!back || kept === undefined || !canRedraft(state)) return state;
	let next: DraftState = {
		...back,
		pool: back.pool.filter((x) => x !== kept),
		discarded: [...back.discarded.filter((x) => x !== kept), kept],
		offerIndex: 0
	};
	delete next.forcedBy;
	if (type && next.slots[type] > 0) next = { ...next, onlyType: type };
	else if (!next.turnedBy) delete next.onlyType;
	return withOffer(next, next.config.offers[0] ?? 1, random);
}

function nextOffer(state: DraftState, random: Random): DraftState {
	let next = state;
	while (next.forced?.length) {
		const [first, ...rest] = next.forced;
		next = { ...next, forced: rest };
		if (next.slots[next.types[first.id]] <= 0) continue;
		return {
			...next,
			offer: [first.id],
			offerIndex: Math.max(0, next.config.offers.length - 1),
			forcedBy: first.by
		};
	}
	if (next.forced) {
		next = { ...next };
		delete next.forced;
	}
	// A copy goes to this seat as likely as to any seat still to draft, so copies spread at random.
	const copy = copyType(next);
	if (copy && random() * seatsLeft(next) < next.slots[copy]) return copyOffer(next, copy);
	return withOffer(next, next.config.offers[0] ?? 1, random);
}

/** A type with open seats that only copies fill (Legion's Demons). */
const copyType = (state: DraftState) =>
	Object.keys(state.slots).find(
		(type) => state.copies?.[type] !== undefined && state.slots[type] > 0
	);

/** This seat is a copy, which it can't refuse, told which character in play put it there. */
function copyOffer(state: DraftState, type: SeatedType): DraftState {
	const id = state.copies?.[type] as CharacterId;
	return {
		...state,
		offer: [id],
		offerIndex: Math.max(0, state.config.offers.length - 1),
		forcedBy: id
	};
}

/**
 * Queues the character `id` needs in play, unless it is drafted or queued already, taking it out
 * of the pool. Its type needs an open seat; a Townsfolk seat becomes one when none is open.
 */
function forceRequired(state: DraftState, id: CharacterId): DraftState {
	const needs = state.requires?.[id];
	if (!needs || state.picks.includes(needs) || state.forced?.some((f) => f.id === needs))
		return state;
	const type = state.types[needs];
	let slots = state.slots;
	if (slots[type] <= 0) {
		if (type === 'townsfolk' || slots.townsfolk <= 0) return state;
		slots = { ...slots, townsfolk: slots.townsfolk - 1, [type]: slots[type] + 1 };
	}
	return {
		...state,
		slots,
		pool: state.pool.filter((x) => x !== needs),
		discarded: state.discarded.filter((x) => x !== needs),
		forced: [...(state.forced ?? []), { id: needs, by: id }]
	};
}

/**
 * Applies pending changes in order until one needs the Storyteller: a choice of counts, or,
 * once an "any number" change has set the Outsiders, a fixed Outsider change (apply or keep).
 */
function advance(state: DraftState): DraftState {
	let next = state;
	while (next.pending?.length) {
		const [change, ...rest] = next.pending;
		const { op } = change;
		const current = draftTotal(next, op.type);
		const options = totalsFor(next, op);
		const keep = op.kind === 'delta' && op.type === 'outsider' && next.countSet === true;
		// A change that can't give what it asks for is asked, so the Storyteller sees it.
		const fixed = options[0] === current || wantedTotals(next, op)?.length === 1;
		if (options.length === 1 && fixed && fits(next, op) && (!keep || options[0] === current)) {
			next = { ...applyTotal(next, change, op.type, options[0]), pending: rest };
			continue;
		}
		return { ...next, ask: { characterId: change.characterId, type: op.type, options, current } };
	}
	const done = { ...next };
	delete done.pending;
	return done;
}

function setAside(state: DraftState, ids: readonly CharacterId[]): DraftState {
	if (state.config.recycleUnchosen) return state;
	const gone = new Set(ids);
	return {
		...state,
		pool: state.pool.filter((x) => !gone.has(x)),
		discarded: [...state.discarded, ...ids]
	};
}

/**
 * The state with a fresh offer of up to `size`. When discards have used up every character
 * of a type that still has open slots, those discards go back in the pool first, so the
 * draft can always finish (our fallback; the source doesn't say, and recommends recycling
 * for small scripts).
 */
function withOffer(state: DraftState, size: number, random: Random): DraftState {
	const copy = copyType(state);
	// Only copies' seats are left: the next is one.
	if (copy && seatsLeft(state) === state.slots[copy]) return copyOffer(state, copy);
	const open = (s: DraftState) =>
		s.pool.some((id) => s.slots[s.types[id]] > 0 && s.copies?.[s.types[id]] === undefined);
	let next = state;
	if (!open(next) && seatsLeft(next) > 0) {
		const back = next.discarded.filter(
			(id) => next.slots[next.types[id]] > 0 && next.copies?.[next.types[id]] === undefined
		);
		next = {
			...next,
			pool: [...next.pool, ...back],
			discarded: next.discarded.filter((id) => !back.includes(id))
		};
	}
	return { ...next, offer: makeOffer(next, size, random) };
}

function makeOffer(state: DraftState, size: number, random: Random): CharacterId[] {
	let candidates = state.pool.filter(
		(id) => state.slots[state.types[id]] > 0 && state.copies?.[state.types[id]] === undefined
	);
	{
		// A setup change that can't apply: not offered, unless nothing else fills the seats.
		const applies = candidates.filter((id) => canApply(state, id));
		if (applies.length > 0) candidates = applies;
	}
	if (state.onlyType) {
		const of = candidates.filter((id) => state.types[id] === state.onlyType);
		if (of.length > 0) candidates = of;
	}
	const picked = new Set(state.picks);
	const clashes = (id: CharacterId) => state.jinxed?.[id]?.some((x) => picked.has(x)) ?? false;
	if (state.config.jinxes === 'block') {
		// Blocked unless nothing else can fill the open seats, so the draft can always finish.
		const clear = candidates.filter((id) => !clashes(id));
		if (clear.length > 0) candidates = clear;
	}
	if (state.extraEvil?.some((id) => picked.has(id))) {
		// Ivory draft: one is in, so no other, unless nothing else can fill the open seats.
		const others = new Set(state.extraEvil);
		const clear = candidates.filter((id) => !others.has(id));
		if (clear.length > 0) candidates = clear;
	}
	if (state.config.oneTypePerOffer && candidates.length > 0) {
		// A type with open slots, weighted by how many are open.
		const open = Object.keys(state.slots).filter(
			(t) => state.slots[t] > 0 && candidates.some((id) => state.types[id] === t)
		);
		const total = open.reduce((n, t) => n + state.slots[t], 0);
		let roll = random() * total;
		const type = open.find((t) => (roll -= state.slots[t]) < 0) ?? open[open.length - 1];
		candidates = candidates.filter((id) => state.types[id] === type);
	}
	// Each candidate weighs 1; one jinxed with a drafted character weighs ½ with `reduce`.
	const weight = (id: CharacterId) => (state.config.jinxes === 'reduce' && clashes(id) ? 0.5 : 1);
	const offer: CharacterId[] = [];
	const left = [...candidates];
	while (offer.length < size && left.length > 0) {
		let roll = random() * left.reduce((n, id) => n + weight(id), 0);
		const i = left.findIndex((id) => (roll -= weight(id)) < 0);
		offer.push(left.splice(i < 0 ? left.length - 1 : i, 1)[0]);
	}
	return offer;
}

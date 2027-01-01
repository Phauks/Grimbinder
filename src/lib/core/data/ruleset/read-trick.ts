/**
 * Reads the file of a trick-taking card game (plan M244): the header and setup are read by the
 * same checks as every other game's (`read.ts`), and its deck, play and points here. As with the
 * other games the app runs itself, every check is something that would leave a table stuck.
 */
import { TYPE_ID, type SpecValue } from '#lib/core/data/field-spec.ts';
import { isObject, Issues } from '#lib/core/data/validate.ts';
import { checkDealing, readHeader, readParts, type GameHeader } from './read.ts';
import { TRICK_PARTS, type PlayRules } from './trick-parts.ts';

export type TrickParts = {
	[K in keyof typeof TRICK_PARTS]: SpecValue<(typeof TRICK_PARTS)[K]['spec']>;
};

/** A trick-taking game: its name and where its rules come from, then every part. */
export type TrickRules = GameHeader & TrickParts;

/** The most a file may ask of a table, whoever wrote it, well past any published game's. */
const MOST = { players: 10, suits: 8, rank: 30, rounds: 30, cards: 60, points: 999 };

type Add = (key: string, message: string) => void;

/** `raw` as the file of a trick-taking game, or every problem found in it. */
export function readTrick(
	raw: unknown
): { ok: true; rules: TrickRules } | { ok: false; issues: readonly string[] } {
	const issues = new Issues();
	if (!isObject(raw)) {
		issues.add('', 'expected an object');
		return { ok: false, issues: issues.list };
	}
	const { header, rest } = readHeader(raw, issues);
	const parts = readTrickParts(rest, '', issues);
	return parts && header
		? { ok: true, rules: { ...header, ...parts } }
		: { ok: false, issues: issues.list };
}

/** Its parts, read under `path` as `readGameParts` reads a board game's. */
export function readTrickParts(raw: unknown, path: string, issues: Issues): TrickParts | undefined {
	const parts = readParts(TRICK_PARTS, raw, path, issues, true) as TrickParts | undefined;
	if (!parts) return undefined;
	const before = issues.list.length;
	const add: Add = (key, message) => issues.add(path ? `${path}.${key}` : key, message);
	checkDeck(parts, add);
	// Everything else names the deck's cards and is gone through at every player count.
	if (issues.list.length === before)
		for (const check of [checkDeal, checkNames, checkPoints, checkPowers, checkEnd])
			check(parts, add);
	return issues.list.length > before ? undefined : parts;
}

function checkDeck({ deck, setup }: TrickParts, add: Add): void {
	checkDealing({ alignments: [], types: [], setup }, add);
	if (setup.counts) add('setup.counts', 'must be left out: nobody is dealt a character');
	if (setup.min < 2) add('setup.min', 'must be at least 2');
	if (setup.max > MOST.players) add('setup.max', `no more than ${MOST.players}`);
	const ids = new Set(deck.suits.map((s) => s.id));
	if (!ids.size) add('deck.suits', 'at least one');
	if (ids.size > MOST.suits) add('deck.suits', `no more than ${MOST.suits}`);
	if (ids.size !== deck.suits.length) add('deck.suits', 'two share an id');
	deck.suits.forEach(({ id }, i) => {
		if (!TYPE_ID.test(id)) add(`deck.suits[${i}].id`, 'lower-case letters, digits and hyphens');
	});
	if (deck.low > deck.high) add('deck.low', 'more than deck.high');
	if (deck.high > MOST.rank) add('deck.high', `no more than ${MOST.rank}`);
}

/** Every table gets a hand that can be passed from and played. */
function checkDeal(parts: TrickParts, add: Add): void {
	const { deck, setup, pass, play, twists } = parts;
	const sent = (sends: TrickParts['pass'][number]) => sends.reduce((sum, s) => sum + s.count, 0);
	for (let players = setup.min; players <= setup.max; players++) {
		const round = Math.floor(deckOf(parts, players).length / players);
		const hand = deck.deal ?? round;
		if (hand < 1 || hand > round) {
			add('deck', `not enough cards for ${players} players`);
			continue;
		}
		/** What keeps a round played by `rules` from having a trick. */
		const short = (rules: PlayRules) => {
			const { keep = 0, twice, pot = 0, aside } = rules;
			const needs = (twice ? 2 : 1) + pot;
			if (hand - keep < needs) return pot ? 'pot' : 'keep';
			return aside && Math.ceil(hand - (aside.count ?? hand / 2)) < needs ? 'aside' : undefined;
		};
		const leavesNone = (path: string, rules: PlayRules) => {
			const by = short(rules);
			if (by) add(`${path}.${by}`, `leaves no trick at ${players} players`);
		};
		if (pass.some((sends) => sent(sends) > hand))
			add('pass', `too many cards at ${players} players`);
		leavesNone('play', play);
		twists.forEach((twist, i) => {
			if (sent(twist.pass ?? []) > hand)
				add(`twists[${i}].pass`, `too many cards at ${players} players`);
			leavesNone(`twists[${i}].play`, { ...play, ...twist.play });
		});
	}
}

/** Every suit and card a rule names is one of the deck's. */
function checkNames(parts: TrickParts, add: Add): void {
	const suits = new Set(parts.deck.suits.map((s) => s.id));
	const cards = new Set(wholeDeck(parts));
	const suit = (path: string, id: string | undefined) => {
		if (id !== undefined && !suits.has(id)) add(path, `no suit “${id}”`);
	};
	const card = (path: string, id: string | undefined) => {
		if (id !== undefined && !cards.has(id)) add(path, `no card “${id}”`);
	};
	const played = (path: string, { trump, wild, closed }: PlayRules) => {
		suit(`${path}.trump`, trump);
		suit(`${path}.wild`, wild);
		closed?.forEach((id) => suit(`${path}.closed`, id));
	};
	const scored = (path: string, points: Omit<TrickParts['points'], 'all'>) => {
		suit(`${path}.pairs.suit`, points.pairs?.suit);
		suit(`${path}.pairs.with`, points.pairs?.with);
		if (points.pairs && points.pairs.suit === points.pairs.with)
			add(`${path}.pairs.with`, 'the same suit');
		points.double?.forEach((id) => suit(`${path}.double`, id));
		Object.keys(points.suits ?? {}).forEach((id) => suit(`${path}.suits`, id));
		Object.keys(points.cards ?? {}).forEach((id) => card(`${path}.cards`, id));
	};
	parts.deck.without?.forEach(({ cards }, i) =>
		cards?.forEach((id) => card(`deck.without[${i}].cards`, id))
	);
	if (parts.lead.by === 'card') {
		if (parts.lead.card === undefined) add('lead.card', 'missing');
		if (parts.deck.deal !== undefined) add('lead.card', 'needs the whole deck dealt');
		for (let players = parts.setup.min; players <= parts.setup.max; players++) {
			const deck = deckOf(parts, players);
			if (parts.lead.card !== undefined && !deck.includes(parts.lead.card))
				add('lead.card', `not in the deck at ${players} players`);
			else if (deck.length % players) add('lead.card', `may not be dealt at ${players} players`);
		}
	}
	played('play', parts.play);
	scored('points', parts.points);
	parts.twists.forEach((twist, i) => {
		played(`twists[${i}].play`, twist.play ?? {});
		scored(`twists[${i}].points`, twist.points ?? {});
	});
	parts.powers.cards.forEach(({ does }, i) => {
		if (does.kind === 'lead-suit') suit(`powers.cards[${i}].does.suit`, does.suit);
		if ('not' in does) does.not?.forEach((id) => card(`powers.cards[${i}].does.not`, id));
	});
}

function checkPoints({ points, twists }: TrickParts, add: Add): void {
	const inReach = (path: string, values: readonly (number | undefined)[]) => {
		if (values.some((n) => n !== undefined && Math.abs(n) > MOST.points))
			add(path, `no more than ${MOST.points}`);
	};
	const all = ({ suits, cards, trick, none, pairs }: Omit<TrickParts['points'], 'all'>) => [
		...Object.values(suits ?? {}),
		...Object.values(cards ?? {}),
		trick,
		none,
		pairs?.same,
		pairs?.other
	];
	inReach('points', [...all(points), points.all?.winner, points.all?.others]);
	twists.forEach((twist, i) => inReach(`twists[${i}].points`, all(twist.points ?? {})));
}

/** Enough powers to go round, and cards told apart by their ids. */
function checkPowers({ powers, twists, setup }: TrickParts, add: Add): void {
	for (const [path, cards] of [
		['powers.cards', powers.cards],
		['twists', twists]
	] as const) {
		if (new Set(cards.map((c) => c.id)).size !== cards.length) add(path, 'two share an id');
		if (cards.length > MOST.cards) add(path, `no more than ${MOST.cards}`);
	}
	if (powers.cards.length && powers.cards.length < powers.offer * setup.max)
		add('powers.cards', `at least ${powers.offer * setup.max}, for ${setup.max} players`);
}

/** The game ends, and has a round card for every round when it has any. */
function checkEnd({ end, twists }: TrickParts, add: Add): void {
	if (end.rounds === undefined && end.points === undefined)
		add('end', 'needs rounds or points, or nobody ever wins');
	if (end.rounds !== undefined && end.rounds > MOST.rounds)
		add('end.rounds', `no more than ${MOST.rounds}`);
	if (!twists.length) return;
	if (end.rounds === undefined) add('end.rounds', 'missing: each round has its own round card');
	else if (twists.filter((t) => !t.final).length < end.rounds - 1 || twists.length < end.rounds)
		add('twists', 'not enough for every round');
}

/** A card's id: its suit's and its rank. */
export const cardId = (suit: string, rank: number): string => `${suit}-${rank}`;

/** Every card the deck can have, in the order a hand is sorted. */
export function wholeDeck({ deck }: Pick<TrickParts, 'deck'>): string[] {
	const ranks = Array.from({ length: deck.high - deck.low + 1 }, (_, i) => deck.low + i);
	return deck.suits.flatMap(({ id }) => ranks.map((rank) => cardId(id, rank)));
}

/** The cards played with at a table of `players`. */
export function deckOf(parts: Pick<TrickParts, 'deck'>, players: number): string[] {
	const out = (parts.deck.without ?? []).filter((w) => w.players.includes(players));
	return wholeDeck(parts).filter(
		(id) => !out.some((w) => w.cards?.includes(id) || w.ranks?.includes(rankOf(id)))
	);
}

export const rankOf = (card: string): number => Number(card.slice(card.lastIndexOf('-') + 1));
export const suitOf = (card: string): string => card.slice(0, card.lastIndexOf('-'));

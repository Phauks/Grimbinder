/**
 * One Night (Trevor, 2026-12-18: "ultimate werewolf and cheese thief", the One Night Ultimate
 * Werewolf style game, played on one phone passed round first). One card each and three in
 * the centre; one night in a fixed wake order, where cards are looked at and swapped; then one
 * vote, everyone at once. Your role is the card you hold at the end. Rules as
 * https://rulespal.com/one-night-ultimate-werewolf/rulebook and its FAQ give them.
 *
 * The night is two rounds, whatever the players play on (Trevor, 2026-12-18: "Design for
 * multiple options"; one phone passed round, or each player's own device): in the first each
 * player sees their card and makes their move (the Doppelgänger's copy, a swap); in the second
 * each one sees what their role learns and makes any look (the Seer, a lone Werewolf). Every
 * player takes both turns, so nothing gives away who acts. Choices may come in any order: moves
 * are made in wake order, so what anyone sees is what the card showed at their role's turn.
 */
import { pick, playersProblem, type Random, type RoundClock } from '../word-games/table.ts';
import { dayClock } from './day-clock.ts';

export const ONE_NIGHT_FORMAT = 1;
export const ONE_NIGHT_MIN_PLAYERS = 3;
export const ONE_NIGHT_MAX_PLAYERS = 10;
/** Cards left face down in the centre. */
export const CENTRE_CARDS = 3;

/** Every role, in the order New game lists them. */
export const ONE_NIGHT_ROLES = [
	'werewolf',
	'minion',
	'seer',
	'robber',
	'troublemaker',
	'drunk',
	'insomniac',
	'doppelganger',
	'mason',
	'hunter',
	'tanner',
	'villager'
] as const;
export type OneNightRole = (typeof ONE_NIGHT_ROLES)[number];

/** The most copies of a role a game may hold; one for any role not named. */
const MOST: Partial<Record<OneNightRole, number>> = { werewolf: 2, mason: 2, villager: 3 };
export const mostOf = (role: OneNightRole): number => MOST[role] ?? 1;

/** The order roles wake in. Villager, Hunter and Tanner never wake. */
export const WAKE_ORDER: readonly OneNightRole[] = [
	'doppelganger',
	'werewolf',
	'minion',
	'mason',
	'seer',
	'robber',
	'troublemaker',
	'drunk',
	'insomniac'
];

export type OneNightTeam = 'village' | 'werewolf' | 'tanner';
export const teamOf = (role: OneNightRole): OneNightTeam =>
	role === 'werewolf' || role === 'minion' ? 'werewolf' : role === 'tanner' ? 'tanner' : 'village';

/** A card: its role, and on the Doppelgänger's card the role it copied, which it now is. */
export interface Card {
	role: OneNightRole;
	copy?: OneNightRole;
}
/** What a card is at the end: the Doppelgänger's card is what it copied. */
export const cardRole = (card: Card): OneNightRole => card.copy ?? card.role;

/**
 * A player's night choices. Places are seats `0` to players - 1, then the centre cards as
 * players, players + 1 and players + 2. `copy` is the Doppelgänger's; `move` a swap (the
 * Robber's one seat, the Troublemaker's two, the Drunk's one centre card), none to skip an
 * optional swap; `look` what the Seer or a lone Werewolf looks at.
 */
export interface NightChoice {
	copy?: number;
	move?: number[];
	look?: number[];
}

export type OneNightPhase = 'night' | 'learn' | 'day' | 'hunter' | 'done';

export interface OneNightGame {
	/** The day clock, when the host set one. */
	clock?: RoundClock;
	format: typeof ONE_NIGHT_FORMAT;
	players: string[];
	/** Every card as dealt: one per seat, then the centre. */
	dealt: Card[];
	choices: NightChoice[];
	phase: OneNightPhase;
	/** Who has finished this round of the night (each player's own device, or the one phone). */
	done: boolean[];
	/** Who died, once the table has voted. */
	dead?: number[];
	/** Dead Hunters still to say who they pointed at. */
	hunters?: number[];
}

export interface OneNightSetup {
	players: readonly string[];
	/** The day clock in seconds, any length the host likes (Trevor, 2026-12-18); 0 for none. */
	clockSeconds?: number;
	cards: Partial<Record<OneNightRole, number>>;
}

export const cardCount = (cards: OneNightSetup['cards']): number =>
	ONE_NIGHT_ROLES.reduce((sum, role) => sum + (cards[role] ?? 0), 0);

/** What keeps the setup from starting, or none. */
export function setupProblem(setup: OneNightSetup): 'players' | 'names' | 'cards' | undefined {
	const count = setup.players.length;
	if (count < ONE_NIGHT_MIN_PLAYERS || count > ONE_NIGHT_MAX_PLAYERS) return 'players';
	const players = playersProblem(setup.players);
	if (players) return players;
	const tooMany = ONE_NIGHT_ROLES.some((role) => (setup.cards[role] ?? 0) > mostOf(role));
	return tooMany || cardCount(setup.cards) !== count + CENTRE_CARDS ? 'cards' : undefined;
}

/** A new game from its setup, the cards shuffled and dealt. Throws on a setup with a problem. */
export function startOneNight(setup: OneNightSetup, random: Random = Math.random): OneNightGame {
	const problem = setupProblem(setup);
	if (problem) throw new Error(`One Night setup: ${problem}`);
	const deck: OneNightRole[] = ONE_NIGHT_ROLES.flatMap((role) =>
		Array.from({ length: setup.cards[role] ?? 0 }, () => role)
	);
	const dealt: Card[] = [];
	while (deck.length) dealt.push({ role: deck.splice(pick(deck.length, random), 1)[0] });
	return {
		format: ONE_NIGHT_FORMAT,
		players: setup.players.map((n) => n.trim()),
		dealt,
		choices: setup.players.map(() => ({})),
		phase: 'night',
		done: setup.players.map(() => false),
		clock: dayClock(setup.clockSeconds)
	};
}

export const isCentre = (game: OneNightGame, place: number): boolean =>
	place >= game.players.length;
export const centrePlaces = (game: OneNightGame): number[] =>
	Array.from({ length: CENTRE_CARDS }, (_, i) => game.players.length + i);
const otherSeats = (game: OneNightGame, seat: number): number[] =>
	game.players.flatMap((_, s) => (s === seat ? [] : [s]));

/** The Doppelgänger's seat, if one was dealt to a player. */
function doppelSeat(game: OneNightGame): number | undefined {
	const seat = game.dealt.findIndex(
		(c, place) => c.role === 'doppelganger' && !isCentre(game, place)
	);
	return seat < 0 ? undefined : seat;
}

/** What the Doppelgänger copied, once they have chosen. */
export function copiedRole(game: OneNightGame): OneNightRole | undefined {
	const seat = doppelSeat(game);
	const target = seat === undefined ? undefined : game.choices[seat]?.copy;
	return target === undefined ? undefined : game.dealt[target].role;
}

/**
 * The role a seat wakes as: the card it was dealt, the Doppelgänger as what it copied. A card
 * moved earlier in the night changes nothing; each player acts for the card they saw.
 */
export function wakesAs(game: OneNightGame, seat: number): OneNightRole {
	const dealt = game.dealt[seat].role;
	return dealt === 'doppelganger' ? (copiedRole(game) ?? dealt) : dealt;
}

/** The seats that wake together as `role` (the Werewolves, the Masons), the Doppelgänger too. */
export function wakeGroup(game: OneNightGame, role: OneNightRole): number[] {
	return game.players.flatMap((_, seat) => (wakesAs(game, seat) === role ? [seat] : []));
}

/** A lone Werewolf: the only one awake, who may look at a centre card. */
export const isLoneWolf = (game: OneNightGame, seat: number): boolean =>
	wakesAs(game, seat) === 'werewolf' && wakeGroup(game, 'werewolf').length === 1;

/** A role whose card moves are its night: the Robber's, Troublemaker's and Drunk's swaps. */
const MOVERS: ReadonlySet<OneNightRole> = new Set(['robber', 'troublemaker', 'drunk']);

/** What a seat's move may be: which places, how many, and whether it may skip. */
export function moveOf(
	game: OneNightGame,
	seat: number
): { places: number[]; count: number; optional: boolean } | undefined {
	const role = wakesAs(game, seat);
	if (!MOVERS.has(role)) return undefined;
	if (role === 'drunk') return { places: centrePlaces(game), count: 1, optional: false };
	return {
		places: otherSeats(game, seat),
		count: role === 'troublemaker' ? 2 : 1,
		optional: true
	};
}

/** What a seat may look at in the second pass: the Seer's choice, a lone Werewolf's. */
export function lookOf(
	game: OneNightGame,
	seat: number
): { seats: number[]; centre: number } | undefined {
	if (wakesAs(game, seat) === 'seer') return { seats: otherSeats(game, seat), centre: 2 };
	if (isLoneWolf(game, seat)) return { seats: [], centre: 1 };
	return undefined;
}

const swap = (cards: Card[], a: number, b: number) => ([cards[a], cards[b]] = [cards[b], cards[a]]);

/** Applies one waking role's move to `cards`. */
function applyMove(game: OneNightGame, cards: Card[], seat: number) {
	const move = game.choices[seat]?.move;
	if (!move?.length) return;
	if (wakesAs(game, seat) === 'troublemaker') {
		if (move.length === 2) swap(cards, move[0], move[1]);
	} else swap(cards, seat, move[0]);
}

/**
 * The cards at the moments players look: after the Doppelgänger (what the Seer, a lone
 * Werewolf and a Doppelgänger-Robber see), after the Robber (the Robber's new card), and at
 * dawn (the Insomniac's, and every role at the end).
 */
export interface NightCards {
	afterDoppel: Card[];
	afterRobber: Card[];
	dawn: Card[];
}

export function nightCards(game: OneNightGame): NightCards {
	const cards = game.dealt.map((c) => ({ ...c }));
	const doppel = doppelSeat(game);
	const copied = copiedRole(game);
	if (doppel !== undefined && copied) {
		cards[doppel] = { role: 'doppelganger', copy: copied };
		applyMove(game, cards, doppel);
	}
	const afterDoppel = cards.map((c) => ({ ...c }));
	const actsAs = (role: OneNightRole) =>
		game.players.flatMap((_, s) => (game.dealt[s].role === role ? [s] : []));
	for (const seat of actsAs('robber')) applyMove(game, cards, seat);
	const afterRobber = cards.map((c) => ({ ...c }));
	for (const seat of actsAs('troublemaker')) applyMove(game, cards, seat);
	for (const seat of actsAs('drunk')) applyMove(game, cards, seat);
	return { afterDoppel, afterRobber, dawn: cards };
}

/** What a seat learns in the second pass. */
export type Learned =
	| { kind: 'nothing' }
	| { kind: 'copied'; seat: number; role: OneNightRole }
	| { kind: 'werewolves'; seats: number[] }
	| { kind: 'masons'; seats: number[] }
	| { kind: 'took'; seat: number; role: OneNightRole }
	| { kind: 'kept' }
	| { kind: 'own'; role: OneNightRole }
	| { kind: 'looked'; cards: { place: number; role: OneNightRole }[] };

/** Everything a seat learns tonight, in the order it happened, its look once made. */
export function learnedBy(game: OneNightGame, seat: number): Learned[] {
	const cards = nightCards(game);
	const out: Learned[] = [];
	const dealt = game.dealt[seat].role;
	const role = wakesAs(game, seat);
	const choice = game.choices[seat] ?? {};
	if (dealt === 'doppelganger' && choice.copy !== undefined)
		out.push({ kind: 'copied', seat: choice.copy, role });
	if (role === 'werewolf' || role === 'minion') {
		const wolves = wakeGroup(game, 'werewolf').filter((s) => s !== seat);
		out.push({ kind: 'werewolves', seats: wolves });
	}
	if (role === 'mason')
		out.push({ kind: 'masons', seats: wakeGroup(game, 'mason').filter((s) => s !== seat) });
	if (role === 'robber') {
		const target = choice.move?.[0];
		const at = dealt === 'doppelganger' ? cards.afterDoppel : cards.afterRobber;
		out.push(
			target === undefined
				? { kind: 'kept' }
				: { kind: 'took', seat: target, role: cardRole(at[seat]) }
		);
	}
	if (role === 'insomniac') out.push({ kind: 'own', role: cardRole(cards.dawn[seat]) });
	if (choice.look?.length)
		out.push({
			kind: 'looked',
			cards: choice.look.map((place) => ({ place, role: cardRole(cards.afterDoppel[place]) }))
		});
	return out.length ? out : [{ kind: 'nothing' }];
}

/** The card a player sees at the start of their first turn. */
export const dealtTo = (game: OneNightGame, seat: number): OneNightRole => game.dealt[seat].role;

const withChoice = (game: OneNightGame, seat: number, choice: NightChoice): OneNightGame => ({
	...game,
	choices: game.choices.map((c, s) => (s === seat ? { ...c, ...choice } : c))
});

/** The Doppelgänger copies another player's card (first pass). */
export function copy(game: OneNightGame, seat: number, target: number): OneNightGame {
	return withChoice(game, seat, { copy: target });
}

/** A seat's swap (first pass); an empty list skips an optional one. */
export function move(game: OneNightGame, seat: number, places: number[]): OneNightGame {
	return withChoice(game, seat, { move: places });
}

/** What the Seer or a lone Werewolf looks at (second pass). */
export function look(game: OneNightGame, seat: number, places: number[]): OneNightGame {
	return withChoice(game, seat, { look: places });
}

/** One phone passed round: whose turn it is, the first player not yet done this round. */
export function nextTurn(game: OneNightGame): number | undefined {
	const seat = game.done.indexOf(false);
	return seat < 0 ? undefined : seat;
}

/**
 * `seat` has finished this round of the night; once everyone has, the next round, then the
 * day. Finishing twice changes nothing.
 */
export function finished(game: OneNightGame, seat: number): OneNightGame {
	if (game.phase !== 'night' && game.phase !== 'learn') return game;
	const done = game.done.map((d, s) => d || s === seat);
	if (done.includes(false)) return { ...game, done };
	return {
		...game,
		done: done.map(() => false),
		phase: game.phase === 'night' ? 'learn' : 'day'
	};
}

const deadHunters = (game: OneNightGame, dead: readonly number[], dawn: Card[]) =>
	dead.filter((s) => cardRole(dawn[s]) === 'hunter');

/**
 * The table voted: `most` holds everyone tied for the most votes, none when no one got more
 * than one (then no one dies). A dead Hunter then says who they pointed at.
 */
export function voted(game: OneNightGame, most: readonly number[]): OneNightGame {
	const dead = [...new Set(most)].sort((a, b) => a - b);
	const hunters = deadHunters(game, dead, nightCards(game).dawn);
	return { ...game, dead, hunters, phase: hunters.length ? 'hunter' : 'done' };
}

/** A dead Hunter's target dies too, whatever their votes; a Hunter they hit asks in turn. */
export function hunterShot(game: OneNightGame, target: number): OneNightGame {
	const [hunter, ...rest] = game.hunters ?? [];
	if (hunter === undefined) return game;
	const dead = game.dead ?? [];
	if (dead.includes(target))
		return { ...game, hunters: rest, phase: rest.length ? 'hunter' : 'done' };
	const hit = deadHunters(game, [target], nightCards(game).dawn);
	const hunters = [...rest, ...hit];
	return {
		...game,
		dead: [...dead, target].sort((a, b) => a - b),
		hunters,
		phase: hunters.length ? 'hunter' : 'done'
	};
}

/** Who may a dead Hunter take with them: anyone else still alive. */
export function hunterTargets(game: OneNightGame): number[] {
	const dead = game.dead ?? [];
	return game.players.flatMap((_, s) => (dead.includes(s) ? [] : [s]));
}

/** Who wins, as sides and as players. */
export interface OneNightResult {
	sides: ('village' | 'werewolf' | 'tanner' | 'minion')[];
	winners: number[];
}

/**
 * Who wins (rulebook, Objective and roles; FAQ): the village if a Werewolf died, or if no
 * player is a Werewolf and no one died; the Werewolf team, Minion included, if a player is a
 * Werewolf and none died, unless a Tanner died; a Tanner who died; and with no Werewolves among
 * the players, a Minion who lives while someone else died.
 */
export function result(game: OneNightGame): OneNightResult {
	const dawn = nightCards(game).dawn;
	const dead = new Set(game.dead ?? []);
	const roleAt = (seat: number) => cardRole(dawn[seat]);
	const seats = game.players.map((_, s) => s);
	const wolves = seats.filter((s) => roleAt(s) === 'werewolf');
	const wolfDied = wolves.some((s) => dead.has(s));
	const tannerDied = seats.some((s) => dead.has(s) && roleAt(s) === 'tanner');
	const village = wolfDied || (wolves.length === 0 && dead.size === 0);
	const wolfTeam = wolves.length > 0 && !wolfDied && !tannerDied;
	const minionAlone = (s: number) => wolves.length === 0 && !dead.has(s) && dead.size > 0;
	const wins = (s: number) => {
		const role = roleAt(s);
		if (role === 'tanner') return dead.has(s);
		if (role === 'minion') return wolves.length ? wolfTeam : minionAlone(s);
		return teamOf(role) === 'werewolf' ? wolfTeam : village;
	};
	const winners = seats.filter(wins);
	const sides: OneNightResult['sides'] = [];
	if (village) sides.push('village');
	if (wolfTeam) sides.push('werewolf');
	if (tannerDied) sides.push('tanner');
	if (!wolves.length && seats.some((s) => roleAt(s) === 'minion' && minionAlone(s)))
		sides.push('minion');
	return { sides, winners };
}

/** A saved game, or none when it is not one this build plays (another format). */
export function readOneNight(raw: unknown): OneNightGame | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const game = raw as Partial<OneNightGame>;
	if (
		game.format !== ONE_NIGHT_FORMAT ||
		!Array.isArray(game.players) ||
		!Array.isArray(game.dealt) ||
		!Array.isArray(game.choices) ||
		!Array.isArray(game.done)
	)
		return undefined;
	return game as OneNightGame;
}

/**
 * An election game in play (rules.ts): pure, so the room server runs it for a table of own
 * devices or an online room, and a shared device runs the same code for itself (Trevor,
 * 2026-12-18: "Design for multiple options"). Nobody reads the state itself: each seat sees
 * `seatView`, and everyone sees `tableView`.
 *
 * A round (from each game's `source`, paraphrased): the leader nominates, everyone living votes
 * at once, and more than half yes elects the nominees (a tie fails). A failed vote moves the
 * fail track on; at its limit the top card is enacted with no power, or a team wins. Then:
 * - Policies (Crooked Council): the leader draws cards, discards one and passes
 *   the rest; the partner enacts one (or, once unlocked, asks to veto). A filled track space
 *   may give the leader a power.
 * - Quests (https://rulespal.com/resistance-avalon/rulebook): each seat on the team plays one
 *   card face down; enough fail cards sink the quest. When one team has won its quests, the
 *   other may have a last chance to name a role.
 * The lead passes clockwise after every round.
 */
import { rowAt } from '#lib/core/data/ruleset/deal-counts.ts';
import { readElection } from '#lib/core/data/ruleset/read-election.ts';
import {
	cardsOf,
	electionRules,
	powerAt,
	questsAt,
	roleOf,
	type ElectionRules,
	type Power
} from './rules.ts';

export type Random = () => number;

export type Phase =
	| 'nominate'
	| 'vote'
	| 'leader-cards'
	| 'partner-cards'
	| 'veto'
	| 'power'
	| 'quest'
	| 'last-chance'
	| 'over';

/** What a seat learned on its own: a seat's team, or the top cards. */
export type Learned =
	{ kind: 'team'; seat: number; team: string } | { kind: 'top'; cards: string[] };

export type LogEntry =
	| {
			kind: 'election';
			round: number;
			leader: number;
			/** The nominees: the partner, or the team. */
			team: number[];
			/** Each seat's vote; none for the dead. */
			votes: (boolean | null)[];
			elected: boolean;
	  }
	| { kind: 'enacted'; round: number; card: string; forced: boolean }
	| { kind: 'veto'; round: number }
	| { kind: 'power'; round: number; power: Power; leader: number; target?: number }
	| {
			kind: 'quest';
			round: number;
			/** The quest's number, from 1. */
			quest: number;
			team: number[];
			/** How many of each card were played; never who played which. */
			cards: Record<string, number>;
			result: string;
	  }
	| { kind: 'named'; round: number; by: number; target: number; right: boolean };

export type WinReason = 'track' | 'elected' | 'killed' | 'rejected' | 'named' | 'missed';

export interface ElectionGame {
	game: string;
	version: number;
	/**
	 * The file it is played from, when the app doesn't bring the game: a game in play keeps the
	 * file it started with, so an edit or a download never changes it.
	 */
	rules?: ElectionRules;
	names: string[];
	roles: string[];
	dead: boolean[];
	round: number;
	phase: Phase;
	leader: number;
	/** The seat the lead returns to after a special election. */
	resumeAfter?: number;
	/** The nominees, then the elected partner or team. */
	nominated: number[];
	votes: (boolean | null)[];
	/** Each seat's quest card while a quest is played; none for the seats off it. */
	played: (string | null)[];
	/** Each quest's result card, in order. */
	results: string[];
	failed: number;
	lastLeader?: number;
	lastPartner?: number;
	deck: string[];
	discard: string[];
	/** The cards in the government's hands. */
	hand: string[];
	/** The leader refused a veto: the partner must enact. */
	vetoRefused?: boolean;
	enacted: Record<string, number>;
	power?: Power;
	investigated: number[];
	/** What each seat learned on its own, by seat. */
	learned: Learned[][];
	log: LogEntry[];
	winner?: { team: string; reason: WinReason };
}

export type Action =
	| { kind: 'nominate'; seats: number[] }
	| { kind: 'vote'; yes: boolean }
	| { kind: 'discard'; index: number }
	| { kind: 'enact'; index: number }
	| { kind: 'veto' }
	| { kind: 'veto-answer'; agree: boolean }
	| { kind: 'power'; seat?: number }
	| { kind: 'play'; card: string }
	| { kind: 'name'; seat: number };

/** Why an action was refused. */
export type Refusal = 'not-your-turn' | 'not-now' | 'not-eligible' | 'no-such-card' | 'veto-locked';

function shuffled<T>(items: readonly T[], random: Random): T[] {
	const out = [...items];
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[out[i], out[j]] = [out[j] as T, out[i] as T];
	}
	return out;
}

export function rulesOf(game: ElectionGame): ElectionRules {
	const rules = game.rules ?? electionRules(game.game);
	if (!rules) throw new Error(`unknown election game ${game.game}`);
	return rules;
}

/** What keeps a table from starting: its size for this game, or a blank or repeated name. */
export function startProblem(
	rules: ElectionRules,
	names: readonly string[]
): 'players' | 'names' | undefined {
	const trimmed = names.map((n) => n.trim());
	if (trimmed.length < rules.setup.min || trimmed.length > rules.setup.max) return 'players';
	if (
		trimmed.some((n) => !n) ||
		new Set(trimmed.map((n) => n.toLowerCase())).size !== trimmed.length
	)
		return 'names';
	return undefined;
}

export function startGame(
	rules: ElectionRules,
	names: readonly string[],
	random: Random
): ElectionGame {
	const problem = startProblem(rules, names);
	if (problem) throw new Error(`can't start: ${problem}`);
	const deal = rowAt(rules.setup, names.length) ?? {};
	const roles = shuffled(
		Object.entries(deal).flatMap(([role, count]) => Array<string>(count).fill(role)),
		random
	);
	const deck = shuffled(
		Object.entries(rules.election.policies?.deck ?? {}).flatMap(([card, n]) =>
			Array<string>(n).fill(card)
		),
		random
	);
	return {
		game: rules.id,
		version: rules.version,
		...(electionRules(rules.id) ? {} : { rules }),
		names: names.map((n) => n.trim()),
		roles,
		dead: names.map(() => false),
		round: 1,
		phase: 'nominate',
		leader: Math.floor(random() * names.length),
		nominated: [],
		votes: names.map(() => null),
		played: names.map(() => null),
		results: [],
		failed: 0,
		deck,
		discard: [],
		hand: [],
		enacted: Object.fromEntries(cardsOf(rules).map((c) => [c.id, 0])),
		investigated: [],
		learned: names.map(() => []),
		log: []
	};
}

const living = (game: ElectionGame): number[] =>
	game.names.map((_, i) => i).filter((i) => !game.dead[i]);

function nextAlive(game: ElectionGame, from: number): number {
	for (let step = 1; step <= game.names.length; step++) {
		const seat = (from + step) % game.names.length;
		if (!game.dead[seat]) return seat;
	}
	return from;
}

/** The quest being played or next, from 0; none in a game of policies. */
export function questIndex(game: ElectionGame): number | undefined {
	return rulesOf(game).election.quests ? Math.min(game.results.length, 4) : undefined;
}

/** How many seats the leader nominates: the quest's team, or one partner. */
export function teamSize(game: ElectionGame): number {
	const index = questIndex(game);
	if (index === undefined) return 1;
	return questsAt(rulesOf(game), game.names.length)[index]?.size ?? 1;
}

/**
 * Seats the leader may nominate: alive and not term-limited. A partner is someone else; a
 * quest's team may hold the leader.
 */
export function nominees(game: ElectionGame): number[] {
	const rules = rulesOf(game);
	if (rules.election.quests) return living(game);
	const limit = rules.election.leaderLimitAbove;
	const limitLeader = limit !== undefined && living(game).length > limit;
	return living(game).filter(
		(seat) =>
			seat !== game.leader &&
			!(limit !== undefined && seat === game.lastPartner) &&
			!(limitLeader && seat === game.lastLeader)
	);
}

/** The seat that has the last chance, while it is theirs. */
function lastChanceSeat(game: ElectionGame): number | undefined {
	const role = rulesOf(game).election.quests?.lastChance?.role;
	const seat = game.roles.indexOf(role ?? '');
	return seat < 0 ? undefined : seat;
}

/** Seats the leader may use the power on now, or the last chance may name. */
export function powerTargets(game: ElectionGame): number[] {
	if (game.phase === 'last-chance') {
		const rules = rulesOf(game);
		const by = lastChanceSeat(game);
		const team = roleOf(rules, game.roles[by ?? -1] ?? '')?.alignment;
		return game.names
			.map((_, i) => i)
			.filter((seat) => roleOf(rules, game.roles[seat] ?? '')?.alignment !== team);
	}
	if (game.phase !== 'power' || game.power === 'peek') return [];
	return living(game).filter(
		(seat) =>
			seat !== game.leader && !(game.power === 'investigate' && game.investigated.includes(seat))
	);
}

export function vetoOpen(game: ElectionGame): boolean {
	const veto = rulesOf(game).election.policies?.veto;
	return !!veto && (game.enacted[veto.card] ?? 0) >= veto.from;
}

/** The seats that must act now; none once the game is over. */
export function waitingOn(game: ElectionGame): number[] {
	switch (game.phase) {
		case 'nominate':
		case 'leader-cards':
		case 'veto':
		case 'power':
			return [game.leader];
		case 'vote':
			return living(game).filter((seat) => game.votes[seat] === null);
		case 'partner-cards':
			return game.nominated.slice(0, 1);
		case 'quest':
			return game.nominated.filter((seat) => game.played[seat] === null);
		case 'last-chance': {
			const seat = lastChanceSeat(game);
			return seat === undefined ? [] : [seat];
		}
		case 'over':
			return [];
	}
}

/** Refills the deck from the discards when fewer cards are left than a government draws. */
function refill(game: ElectionGame, random: Random): ElectionGame {
	const draw = rulesOf(game).election.policies?.draw ?? 0;
	if (!draw || game.deck.length >= draw) return game;
	return { ...game, deck: [...game.deck, ...shuffled(game.discard, random)], discard: [] };
}

/** A track filled to its length wins for the card's team. */
function trackWinner(game: ElectionGame): ElectionGame {
	const rules = rulesOf(game);
	for (const track of rules.election.policies?.tracks ?? []) {
		if ((game.enacted[track.card] ?? 0) < track.length) continue;
		const team = cardsOf(rules).find((c) => c.id === track.card)?.alignment;
		if (team) return over(game, team, 'track');
	}
	return game;
}

function over(game: ElectionGame, team: string, reason: WinReason): ElectionGame {
	return { ...game, phase: 'over', winner: { team, reason }, hand: [], power: undefined };
}

/** The next government: the lead moves on (back after a special election). */
function nextRound(game: ElectionGame): ElectionGame {
	if (game.phase === 'over') return game;
	const from = game.resumeAfter ?? game.leader;
	return {
		...game,
		phase: 'nominate',
		leader: nextAlive(game, from),
		resumeAfter: undefined,
		nominated: [],
		played: game.names.map(() => null),
		hand: [],
		vetoRefused: undefined,
		power: undefined,
		round: game.round + 1,
		votes: game.names.map(() => null)
	};
}

/**
 * Another failed election. At the limit a team wins, or the top card is enacted with no power.
 */
function failOne(game: ElectionGame, random: Random): ElectionGame {
	const rules = rulesOf(game);
	const failed = game.failed + 1;
	if (failed < rules.election.failLimit) return { ...game, failed };
	const wins = rules.election.failLimitWins;
	if (wins) return over({ ...game, failed }, wins, 'rejected');
	const [top, ...deck] = game.deck;
	if (!top) return { ...game, failed: 0 };
	let next: ElectionGame = {
		...game,
		deck,
		failed: 0,
		lastLeader: undefined,
		lastPartner: undefined,
		enacted: { ...game.enacted, [top]: (game.enacted[top] ?? 0) + 1 },
		log: [...game.log, { kind: 'enacted', round: game.round, card: top, forced: true }]
	};
	next = trackWinner(next);
	return refill(next, random);
}

/**
 * Seat `by` takes `action`. The game after it, or why it was refused. The leader's moves come
 * from the leader's seat; a vote from each living seat; the partner's from the partner's.
 */
export function act(
	game: ElectionGame,
	by: number,
	action: Action,
	random: Random
): ElectionGame | Refusal {
	if (!waitingOn(game).includes(by)) return 'not-your-turn';
	const rules = rulesOf(game);
	switch (action.kind) {
		case 'nominate': {
			if (game.phase !== 'nominate') return 'not-now';
			const seats = action.seats;
			const allowed = nominees(game);
			if (
				seats.length !== teamSize(game) ||
				new Set(seats).size !== seats.length ||
				seats.some((seat) => !allowed.includes(seat))
			)
				return 'not-eligible';
			return { ...game, phase: 'vote', nominated: seats, votes: game.names.map(() => null) };
		}
		case 'vote': {
			if (game.phase !== 'vote') return 'not-now';
			const votes = game.votes.map((v, i) => (i === by ? action.yes : v));
			const cast = { ...game, votes };
			if (waitingOn(cast).length) return cast;
			return tally(cast, random);
		}
		case 'discard': {
			if (game.phase !== 'leader-cards') return 'not-now';
			if (!game.hand[action.index]) return 'no-such-card';
			const discarded = game.hand[action.index] as string;
			return {
				...game,
				phase: 'partner-cards',
				hand: game.hand.filter((_, i) => i !== action.index),
				discard: [...game.discard, discarded]
			};
		}
		case 'enact': {
			if (game.phase !== 'partner-cards') return 'not-now';
			const card = game.hand[action.index];
			if (!card) return 'no-such-card';
			const rest = game.hand.filter((_, i) => i !== action.index);
			const filled = (game.enacted[card] ?? 0) + 1;
			let next: ElectionGame = {
				...game,
				hand: [],
				failed: 0,
				discard: [...game.discard, ...rest],
				enacted: { ...game.enacted, [card]: filled },
				log: [...game.log, { kind: 'enacted', round: game.round, card, forced: false }]
			};
			next = trackWinner(next);
			if (next.phase === 'over') return next;
			next = refill(next, random);
			const power = powerAt(rules, card, filled, game.names.length);
			if (power) return { ...next, phase: 'power', power };
			return nextRound(next);
		}
		case 'veto': {
			if (game.phase !== 'partner-cards') return 'not-now';
			if (!vetoOpen(game) || game.vetoRefused) return 'veto-locked';
			return { ...game, phase: 'veto' };
		}
		case 'veto-answer': {
			if (game.phase !== 'veto') return 'not-now';
			if (!action.agree) return { ...game, phase: 'partner-cards', vetoRefused: true };
			let next: ElectionGame = {
				...game,
				discard: [...game.discard, ...game.hand],
				hand: [],
				log: [...game.log, { kind: 'veto', round: game.round }]
			};
			next = refill(failOne(next, random), random);
			return nextRound(next);
		}
		case 'power':
			return usePower(game, action.seat);
		case 'play':
			return play(game, by, action.card);
		case 'name':
			return name(game, by, action.seat);
	}
}

/** A seat on the quest plays its card; the last card in settles the quest. */
function play(game: ElectionGame, by: number, card: string): ElectionGame | Refusal {
	if (game.phase !== 'quest') return 'not-now';
	const rules = rulesOf(game);
	const rule = cardsOf(rules).find((c) => c.id === card);
	const team = roleOf(rules, game.roles[by] ?? '')?.alignment ?? '';
	if (!rule || (rule.playedBy && !rule.playedBy.includes(team))) return 'no-such-card';
	const played = game.played.map((c, seat) => (seat === by ? card : c));
	const cast = { ...game, played };
	if (waitingOn(cast).length) return cast;
	return settleQuest(cast);
}

function settleQuest(game: ElectionGame): ElectionGame {
	const rules = rulesOf(game);
	const quests = rules.election.quests!;
	const index = game.results.length;
	const needed = questsAt(rules, game.names.length)[index]?.fails ?? 1;
	const cards: Record<string, number> = Object.fromEntries(quests.cards.map((c) => [c.id, 0]));
	for (const card of game.played) if (card) cards[card] = (cards[card] ?? 0) + 1;
	const failCards = quests.cards.filter((c) => c.fails).reduce((n, c) => n + (cards[c.id] ?? 0), 0);
	const sunk = failCards >= needed;
	const result = quests.cards.find((c) => !!c.fails === sunk)?.id ?? '';
	const won = (game.enacted[result] ?? 0) + 1;
	const next: ElectionGame = {
		...game,
		played: game.names.map(() => null),
		results: [...game.results, result],
		failed: 0,
		enacted: { ...game.enacted, [result]: won },
		log: [
			...game.log,
			{
				kind: 'quest',
				round: game.round,
				quest: index + 1,
				team: game.nominated,
				cards,
				result
			}
		]
	};
	if (won < quests.wins) return nextRound(next);
	const team = quests.cards.find((c) => c.id === result)?.alignment ?? '';
	const chance = quests.lastChance;
	if (chance && roleOf(rules, chance.role)?.alignment !== team && game.roles.includes(chance.role))
		return { ...next, phase: 'last-chance', nominated: [] };
	return over(next, team, 'track');
}

/** The last chance names a seat: naming its target wins for its team, else the other wins. */
function name(game: ElectionGame, by: number, target: number): ElectionGame | Refusal {
	if (game.phase !== 'last-chance') return 'not-now';
	if (!powerTargets(game).includes(target)) return 'not-eligible';
	const rules = rulesOf(game);
	const chance = rules.election.quests!.lastChance!;
	const right = game.roles[target] === chance.target;
	const logged: ElectionGame = {
		...game,
		log: [...game.log, { kind: 'named', round: game.round, by, target, right }]
	};
	const team = roleOf(rules, chance.role)?.alignment ?? '';
	const other = rules.alignments.find((t) => t.id !== team)?.id ?? '';
	return right ? over(logged, team, 'named') : over(logged, other, 'missed');
}

function tally(game: ElectionGame, random: Random): ElectionGame {
	const rules = rulesOf(game);
	const voters = living(game);
	const yes = voters.filter((seat) => game.votes[seat] === true).length;
	const elected = yes * 2 > voters.length;
	const partner = game.nominated[0] as number;
	const logged: ElectionGame = {
		...game,
		log: [
			...game.log,
			{
				kind: 'election',
				round: game.round,
				leader: game.leader,
				team: game.nominated,
				votes: game.votes.map((v, i) => (game.dead[i] ? null : v)),
				elected
			}
		]
	};
	if (!elected) return nextRound(failOne(logged, random));
	if (rules.election.quests)
		return { ...logged, phase: 'quest', played: game.names.map(() => null) };
	const policies = rules.election.policies!;
	const win = policies.electedWin;
	if (win && game.roles[partner] === win.role && (game.enacted[win.card] ?? 0) >= win.from) {
		const team = roleOf(rules, win.role)?.alignment;
		if (team) return over(logged, team, 'elected');
	}
	const drawn = logged.deck.slice(0, policies.draw);
	return {
		...logged,
		phase: 'leader-cards',
		lastLeader: game.leader,
		lastPartner: partner,
		hand: drawn,
		deck: logged.deck.slice(drawn.length)
	};
}

function usePower(game: ElectionGame, target: number | undefined): ElectionGame | Refusal {
	if (game.phase !== 'power' || !game.power) return 'not-now';
	const rules = rulesOf(game);
	const power = game.power;
	const entry = (t?: number): LogEntry => ({
		kind: 'power',
		round: game.round,
		power,
		leader: game.leader,
		...(t === undefined ? {} : { target: t })
	});
	const learn = (fact: Learned): Learned[][] =>
		game.learned.map((own, seat) => (seat === game.leader ? [...own, fact] : own));
	if (power === 'peek') {
		const top = game.deck.slice(0, rules.election.policies?.draw ?? 0);
		return nextRound({
			...game,
			learned: learn({ kind: 'top', cards: top }),
			log: [...game.log, entry()]
		});
	}
	if (target === undefined || !powerTargets(game).includes(target)) return 'not-eligible';
	const logged = { ...game, log: [...game.log, entry(target)] };
	switch (power) {
		case 'investigate': {
			const team = roleOf(rules, game.roles[target] as string)?.alignment ?? '';
			return nextRound({
				...logged,
				investigated: [...game.investigated, target],
				learned: learn({ kind: 'team', seat: target, team })
			});
		}
		case 'special-election':
			return {
				...logged,
				phase: 'nominate',
				resumeAfter: game.resumeAfter ?? game.leader,
				leader: target,
				nominated: [],
				power: undefined,
				hand: [],
				vetoRefused: undefined,
				round: game.round + 1,
				votes: game.names.map(() => null)
			};
		case 'execute': {
			const killed = { ...logged, dead: game.dead.map((d, i) => d || i === target) };
			const win = rules.election.policies?.killedWin;
			if (win && game.roles[target] === win.role) return over(killed, win.alignment, 'killed');
			return nextRound(killed);
		}
	}
}

// ---- What each seat, and the table, may see ----

/** One seat's own view: its role, who it knows, its cards and what it learned. */
export interface SeatView {
	seat: number;
	role: string;
	team: string;
	/** Seats this role learned at the start: each one's role, or only its team. */
	knows: Known[];
	/** The cards in this seat's hands now, as leader, partner or on a quest. */
	hand: string[];
	/** Cards in its hand this seat may not play (a good seat's Fail). */
	unplayable: string[];
	learned: Learned[];
	/** The top cards, while this seat's peek power shows them. */
	peek: string[];
	/** This seat's own vote in this election, until every vote is in. */
	vote: boolean | null;
	/** This seat must act now. */
	acting: boolean;
}

export type Known = { seat: number; role: string } | { seat: number; team: string };

export function seatView(game: ElectionGame, seat: number): SeatView {
	const rules = rulesOf(game);
	const role = roleOf(rules, game.roles[seat] as string);
	const sees =
		role?.sees && (role.seesUpTo === undefined || game.names.length <= role.seesUpTo)
			? role.sees
			: [];
	const holding =
		(game.phase === 'leader-cards' && seat === game.leader) ||
		((game.phase === 'partner-cards' || game.phase === 'veto') && seat === game.nominated[0]);
	const questing = game.phase === 'quest' && waitingOn(game).includes(seat);
	const cards = rules.election.quests?.cards ?? [];
	return {
		seat,
		role: role?.id ?? '',
		team: role?.alignment ?? '',
		knows: game.roles
			.map((r, i): Known =>
				role?.seesAs === 'team'
					? { seat: i, team: roleOf(rules, r)?.alignment ?? '' }
					: { seat: i, role: r }
			)
			.filter((k) => k.seat !== seat && sees.includes(game.roles[k.seat] ?? '')),
		hand: holding ? game.hand : questing ? cards.map((c) => c.id) : [],
		unplayable: questing
			? cards
					.filter((c) => c.playedBy && !c.playedBy.includes(role?.alignment ?? ''))
					.map((c) => c.id)
			: [],
		learned: game.learned[seat] ?? [],
		peek:
			game.phase === 'power' && game.power === 'peek' && seat === game.leader
				? game.deck.slice(0, rules.election.policies?.draw ?? 0)
				: [],
		vote: game.phase === 'vote' ? (game.votes[seat] ?? null) : null,
		acting: waitingOn(game).includes(seat)
	};
}

/** What everyone at the table may see: the board, who holds office, who voted, the past. */
export interface TableView {
	game: string;
	names: string[];
	dead: boolean[];
	round: number;
	phase: Phase;
	leader: number;
	/** The nominees, then the elected partner or team. */
	nominated: number[];
	/** How many seats the leader nominates now. */
	teamSize: number;
	/** Who has voted this election (not how); the votes show in the log once all are in. */
	voted: boolean[];
	/** Who on the quest has played (not what). */
	played: boolean[];
	/** Each quest's team and the fail cards that sink it, and the result once played. */
	quests: { size: number; fails: number; result?: string }[];
	failed: number;
	/** Seats the leader can't nominate now. */
	termLimited: number[];
	/** Seats the leader may nominate now. */
	nominees: number[];
	/** Seats the leader may use the power on now (who was investigated is public), or the last chance may name. */
	targets: number[];
	enacted: Record<string, number>;
	deck: number;
	discard: number;
	vetoOpen: boolean;
	/** The partner asked to veto, or the leader refused one. */
	veto?: 'asked' | 'refused';
	power?: Power;
	waitingOn: number[];
	log: LogEntry[];
	winner?: ElectionGame['winner'];
	/** Every seat's role, once the game is over. */
	roles?: string[];
}

export function tableView(game: ElectionGame): TableView {
	const limited = living(game).filter(
		(seat) => seat !== game.leader && !nominees(game).includes(seat)
	);
	return {
		game: game.game,
		names: game.names,
		dead: game.dead,
		round: game.round,
		phase: game.phase,
		leader: game.leader,
		nominated: game.nominated,
		teamSize: teamSize(game),
		voted: game.votes.map((v) => v !== null),
		played: game.played.map((c) => c !== null),
		quests: questsAt(rulesOf(game), game.names.length).map((q, i) => ({
			...q,
			...(game.results[i] === undefined ? {} : { result: game.results[i] })
		})),
		failed: game.failed,
		termLimited: game.phase === 'nominate' ? limited : [],
		nominees: game.phase === 'nominate' ? nominees(game) : [],
		targets: powerTargets(game),
		enacted: game.enacted,
		deck: game.deck.length,
		discard: game.discard.length,
		vetoOpen: vetoOpen(game),
		...(game.phase === 'veto' ? { veto: 'asked' as const } : {}),
		...(game.vetoRefused ? { veto: 'refused' as const } : {}),
		...(game.power ? { power: game.power } : {}),
		waitingOn: waitingOn(game),
		log: game.log,
		...(game.winner ? { winner: game.winner, roles: game.roles } : {})
	};
}

/**
 * A game this device saved, or undefined when it isn't one of this build's: another game's,
 * another version's, or not a game (never migrated, Trevor 2026-11-10).
 */
export function readElectionGame(raw: unknown): ElectionGame | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const game = raw as Partial<ElectionGame>;
	const own = game.rules === undefined ? undefined : readElection(game.rules);
	if (own && !(own.ok && own.rules.id === game.game)) return undefined;
	const rules = own?.ok
		? own.rules
		: typeof game.game === 'string'
			? electionRules(game.game)
			: undefined;
	if (!rules || game.version !== rules.version) return undefined;
	const seats = game.names?.length ?? 0;
	const arrays = [game.roles, game.dead, game.votes, game.played, game.learned];
	if (!Array.isArray(game.names) || seats < rules.setup.min || seats > rules.setup.max)
		return undefined;
	if (arrays.some((a) => !Array.isArray(a) || a.length !== seats)) return undefined;
	const lists = [game.deck, game.discard, game.hand, game.nominated, game.results];
	if (lists.some((list) => !Array.isArray(list))) return undefined;
	if (!Array.isArray(game.log) || typeof game.enacted !== 'object' || game.enacted === null)
		return undefined;
	if (typeof game.leader !== 'number' || typeof game.round !== 'number') return undefined;
	return game as ElectionGame;
}

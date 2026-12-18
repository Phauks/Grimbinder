/**
 * An election game in play (rules.ts): pure, so the room server runs it for a table of own
 * devices or an online room, and a shared device runs the same code for itself (Trevor,
 * 2026-12-18: "Design for multiple options"). Nobody reads the state itself: each seat sees
 * `seatView`, and everyone sees `tableView`.
 *
 * A round (from https://secrethitler.io/rules, paraphrased): the leader nominates a partner,
 * everyone living votes at once, and more than half yes elects them. A failed vote moves the
 * fail track on, and at its limit the top card is enacted with no power. An elected leader
 * draws cards, discards one and passes the rest; the partner enacts one (or, once unlocked,
 * asks to veto). A filled track space may give the leader a power. The lead passes clockwise.
 */
import { electionRules, powerAt, roleOf, teamOf, type ElectionRules, type Power } from './rules.ts';

export type Random = () => number;

export type Phase =
	'nominate' | 'vote' | 'leader-cards' | 'partner-cards' | 'veto' | 'power' | 'over';

/** What a seat learned on its own: a seat's team, or the top cards. */
export type Learned =
	{ kind: 'team'; seat: number; team: string } | { kind: 'top'; cards: string[] };

export type LogEntry =
	| {
			kind: 'election';
			round: number;
			leader: number;
			partner: number;
			/** Each seat's vote; none for the dead. */
			votes: (boolean | null)[];
			elected: boolean;
	  }
	| { kind: 'enacted'; round: number; card: string; forced: boolean }
	| { kind: 'veto'; round: number }
	| { kind: 'power'; round: number; power: Power; leader: number; target?: number };

export interface ElectionGame {
	game: string;
	version: number;
	names: string[];
	roles: string[];
	dead: boolean[];
	round: number;
	phase: Phase;
	leader: number;
	/** The seat the lead returns to after a special election. */
	resumeAfter?: number;
	/** The nominee, then the elected partner. */
	partner?: number;
	votes: (boolean | null)[];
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
	winner?: { team: string; reason: 'track' | 'elected' | 'killed' };
}

export type Action =
	| { kind: 'nominate'; seat: number }
	| { kind: 'vote'; yes: boolean }
	| { kind: 'discard'; index: number }
	| { kind: 'enact'; index: number }
	| { kind: 'veto' }
	| { kind: 'veto-answer'; agree: boolean }
	| { kind: 'power'; seat?: number };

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
	const rules = electionRules(game.game);
	if (!rules) throw new Error(`unknown election game ${game.game}`);
	return rules;
}

/** What keeps a table from starting: its size for this game, or a blank or repeated name. */
export function startProblem(
	rules: ElectionRules,
	names: readonly string[]
): 'players' | 'names' | undefined {
	const trimmed = names.map((n) => n.trim());
	if (trimmed.length < rules.players.min || trimmed.length > rules.players.max) return 'players';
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
	const deal = rules.deal[String(names.length)] ?? {};
	const roles = shuffled(
		Object.entries(deal).flatMap(([role, count]) => Array<string>(count).fill(role)),
		random
	);
	const deck = shuffled(
		Object.entries(rules.policies.deck).flatMap(([card, n]) => Array<string>(n).fill(card)),
		random
	);
	return {
		game: rules.id,
		version: rules.version,
		names: names.map((n) => n.trim()),
		roles,
		dead: names.map(() => false),
		round: 1,
		phase: 'nominate',
		leader: Math.floor(random() * names.length),
		votes: names.map(() => null),
		failed: 0,
		deck,
		discard: [],
		hand: [],
		enacted: Object.fromEntries(rules.policies.tracks.map((t) => [t.card, 0])),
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

/** Seats the leader may nominate: alive, not the leader, and not term-limited. */
export function nominees(game: ElectionGame): number[] {
	const rules = rulesOf(game);
	const limitLeader = living(game).length > rules.election.leaderLimitAbove;
	return living(game).filter(
		(seat) =>
			seat !== game.leader &&
			seat !== game.lastPartner &&
			!(limitLeader && seat === game.lastLeader)
	);
}

/** Seats the leader may use the power on now. */
export function powerTargets(game: ElectionGame): number[] {
	if (game.phase !== 'power' || game.power === 'peek') return [];
	return living(game).filter(
		(seat) =>
			seat !== game.leader && !(game.power === 'investigate' && game.investigated.includes(seat))
	);
}

export function vetoOpen(game: ElectionGame): boolean {
	const veto = rulesOf(game).policies.veto;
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
			return game.partner === undefined ? [] : [game.partner];
		case 'over':
			return [];
	}
}

/** Refills the deck from the discards when fewer cards are left than a government draws. */
function refill(game: ElectionGame, random: Random): ElectionGame {
	if (game.deck.length >= rulesOf(game).policies.draw) return game;
	return { ...game, deck: [...game.deck, ...shuffled(game.discard, random)], discard: [] };
}

/** A track filled to its length wins for the card's team. */
function trackWinner(game: ElectionGame): ElectionGame {
	const rules = rulesOf(game);
	for (const track of rules.policies.tracks) {
		if ((game.enacted[track.card] ?? 0) < track.length) continue;
		const team = rules.policies.cards.find((c) => c.id === track.card)?.team;
		if (team) return over(game, team, 'track');
	}
	return game;
}

function over(
	game: ElectionGame,
	team: string,
	reason: 'track' | 'elected' | 'killed'
): ElectionGame {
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
		partner: undefined,
		hand: [],
		vetoRefused: undefined,
		power: undefined,
		round: game.round + 1,
		votes: game.names.map(() => null)
	};
}

/** Another failed election; at the limit the top card is enacted, with no power. */
function failOne(game: ElectionGame, random: Random): ElectionGame {
	const rules = rulesOf(game);
	const failed = game.failed + 1;
	if (failed < rules.election.failLimit) return { ...game, failed };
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
			if (!nominees(game).includes(action.seat)) return 'not-eligible';
			return { ...game, phase: 'vote', partner: action.seat, votes: game.names.map(() => null) };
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
	}
}

function tally(game: ElectionGame, random: Random): ElectionGame {
	const rules = rulesOf(game);
	const voters = living(game);
	const yes = voters.filter((seat) => game.votes[seat] === true).length;
	const elected = yes * 2 > voters.length;
	const partner = game.partner as number;
	const logged: ElectionGame = {
		...game,
		log: [
			...game.log,
			{
				kind: 'election',
				round: game.round,
				leader: game.leader,
				partner,
				votes: game.votes.map((v, i) => (game.dead[i] ? null : v)),
				elected
			}
		]
	};
	if (!elected) return nextRound(failOne(logged, random));
	const win = rules.policies.electedWin;
	if (win && game.roles[partner] === win.role && (game.enacted[win.card] ?? 0) >= win.from) {
		const team = roleOf(rules, win.role)?.team;
		if (team) return over(logged, team, 'elected');
	}
	const drawn = logged.deck.slice(0, rules.policies.draw);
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
		const top = game.deck.slice(0, rules.policies.draw);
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
			const team = roleOf(rules, game.roles[target] as string)?.team ?? '';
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
				partner: undefined,
				power: undefined,
				hand: [],
				vetoRefused: undefined,
				round: game.round + 1,
				votes: game.names.map(() => null)
			};
		case 'execute': {
			const killed = { ...logged, dead: game.dead.map((d, i) => d || i === target) };
			const win = rules.policies.killedWin;
			if (win && game.roles[target] === win.role) return over(killed, win.team, 'killed');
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
	/** Seats this role learned at the start, with their roles. */
	knows: { seat: number; role: string }[];
	/** The cards in this seat's hands now, as leader or partner. */
	hand: string[];
	learned: Learned[];
	/** The top cards, while this seat's peek power shows them. */
	peek: string[];
	/** This seat's own vote in this election, until every vote is in. */
	vote: boolean | null;
	/** This seat must act now. */
	acting: boolean;
}

export function seatView(game: ElectionGame, seat: number): SeatView {
	const rules = rulesOf(game);
	const role = roleOf(rules, game.roles[seat] as string);
	const sees =
		role?.sees && (role.seesUpTo === undefined || game.names.length <= role.seesUpTo)
			? role.sees
			: [];
	const holding =
		(game.phase === 'leader-cards' && seat === game.leader) ||
		((game.phase === 'partner-cards' || game.phase === 'veto') && seat === game.partner);
	return {
		seat,
		role: role?.id ?? '',
		team: role?.team ?? '',
		knows: game.roles
			.map((r, i) => ({ seat: i, role: r }))
			.filter((k) => k.seat !== seat && sees.includes(k.role)),
		hand: holding ? game.hand : [],
		learned: game.learned[seat] ?? [],
		peek:
			game.phase === 'power' && game.power === 'peek' && seat === game.leader
				? game.deck.slice(0, rules.policies.draw)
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
	partner?: number;
	/** Who has voted this election (not how); the votes show in the log once all are in. */
	voted: boolean[];
	failed: number;
	/** Seats the leader can't nominate now. */
	termLimited: number[];
	/** Seats the leader may nominate now. */
	nominees: number[];
	/** Seats the leader may use the power on now (who was investigated is public). */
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
		...(game.partner === undefined ? {} : { partner: game.partner }),
		voted: game.votes.map((v) => v !== null),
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
	const rules = typeof game.game === 'string' ? electionRules(game.game) : undefined;
	if (!rules || game.version !== rules.version) return undefined;
	const seats = game.names?.length ?? 0;
	const arrays = [game.roles, game.dead, game.votes, game.learned];
	if (!Array.isArray(game.names) || seats < rules.players.min || seats > rules.players.max)
		return undefined;
	if (arrays.some((a) => !Array.isArray(a) || a.length !== seats)) return undefined;
	if (!Array.isArray(game.deck) || !Array.isArray(game.discard) || !Array.isArray(game.hand))
		return undefined;
	if (!Array.isArray(game.log) || typeof game.enacted !== 'object' || game.enacted === null)
		return undefined;
	if (typeof game.leader !== 'number' || typeof game.round !== 'number') return undefined;
	return game as ElectionGame;
}

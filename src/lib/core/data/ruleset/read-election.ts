/**
 * Reads an election game's file (Trevor, 2026-12-22: "Election games first" of every game in
 * one format): the header, teams, roles and setup sheet are read by the same checks as a game
 * played on the board (`read.ts`), and its rounds by `checkElection`. A file must hold together
 * on its own, since a game someone else made plays through the same code as ours: every check
 * here is something that would leave a table stuck.
 */
import { TYPE_ID, type SpecValue } from '#lib/core/data/field-spec.ts';
import { isObject, Issues } from '#lib/core/data/validate.ts';
import { ELECTION_PARTS } from './election-parts.ts';
import { checkDealing, readHeader, readParts, type GameHeader } from './read.ts';

export type ElectionParts = {
	[K in keyof typeof ELECTION_PARTS]: SpecValue<(typeof ELECTION_PARTS)[K]['spec']>;
};

/** An election game: its name and where its rules come from, then every part. */
export type ElectionRules = GameHeader & ElectionParts;

/**
 * The most a file may ask of a room, whoever wrote it: the server builds the deck and deals the
 * roles, so a count is a cost to it. Well past what any published game of this shape uses.
 */
const MOST = { players: 20, deck: 200, track: 20, quests: 9 };

type Add = (key: string, message: string) => void;

/** `raw` as an election game's file, or every problem found in it. */
export function readElection(
	raw: unknown
): { ok: true; rules: ElectionRules } | { ok: false; issues: readonly string[] } {
	const issues = new Issues();
	if (!isObject(raw)) {
		issues.add('', 'expected an object');
		return { ok: false, issues: issues.list };
	}
	const { header, rest } = readHeader(raw, issues);
	const parts = readElectionParts(rest, '', issues);
	return parts && header
		? { ok: true, rules: { ...header, ...parts } }
		: { ok: false, issues: issues.list };
}

/** An election game's parts, read under `path` as `readGameParts` reads a board game's. */
export function readElectionParts(
	raw: unknown,
	path: string,
	issues: Issues
): ElectionParts | undefined {
	const parts = readParts(ELECTION_PARTS, raw, path, issues, true) as ElectionParts | undefined;
	if (!parts) return undefined;
	const before = issues.list.length;
	const add: Add = (key, message) => issues.add(path ? `${path}.${key}` : key, message);
	for (const check of [checkSize, checkDealing, checkElection]) {
		check(parts, add);
		if (issues.list.length > before) return undefined;
	}
	return parts;
}

/** A bundled game, which must read cleanly: a problem is a bug in the app's own data. */
export function bundledElection(raw: unknown): ElectionRules {
	const read = readElection(raw);
	if (!read.ok) throw new Error(`Invalid bundled game:\n${read.issues.join('\n')}`);
	return read.rules;
}

/** Counts within `MOST`, checked first so no later check loops over a huge one. */
function checkSize({ setup, election }: ElectionParts, add: Add): void {
	const most = (key: string, count: number, limit: number) => {
		if (count > limit) add(key, `no more than ${limit}`);
	};
	most('setup.max', setup.max, MOST.players);
	const { policies, quests } = election;
	if (policies) {
		const deck = Object.values(policies.deck).reduce((sum, n) => sum + n, 0);
		most('election.policies.deck', deck, MOST.deck);
		policies.tracks.forEach((track, i) =>
			most(`election.policies.tracks[${i}].length`, track.length, MOST.track)
		);
	}
	if (quests) most('election.quests.wins', quests.wins, MOST.quests);
}

/** What an election game's rounds must agree on, with its teams, roles and tables. */
function checkElection(game: ElectionParts, add: Add): void {
	const teams = new Set(game.alignments.map((a) => a.id));
	const roles = new Set(game.types.map((t) => t.id));
	const { election } = game;
	const { policies, quests } = election;
	const team = (at: string, id: string) => {
		if (!teams.has(id)) add(at, `no alignment “${id}”`);
	};
	const role = (at: string, id: string) => {
		if (!roles.has(id)) add(at, `no type “${id}”`);
	};
	game.types.forEach((type, i) => {
		if (type.alignment === undefined) add(`types[${i}].alignment`, 'missing');
		type.sees?.forEach((id, n) => role(`types[${i}].sees[${n}]`, id));
	});
	if (!election.words.round.includes('{number}')) {
		add('election.words.round', 'must hold {number}');
	}
	if (election.failLimitWins !== undefined) team('election.failLimitWins', election.failLimitWins);
	if (!policies === !quests) {
		add('election', 'must set policies or quests, and not both');
		return;
	}
	const at = policies ? 'election.policies' : 'election.quests';
	const cards = (policies ?? quests!).cards;
	const ids = new Set(cards.map((c) => c.id));
	if (ids.size !== cards.length) add(`${at}.cards`, 'two share an id');
	cards.forEach((card, i) => {
		if (!TYPE_ID.test(card.id)) {
			add(`${at}.cards[${i}].id`, 'lower-case letters, digits and hyphens');
		}
		team(`${at}.cards[${i}].alignment`, card.alignment);
		card.playedBy?.forEach((id, n) => team(`${at}.cards[${i}].playedBy[${n}]`, id));
	});
	if (policies) checkPolicies(game, policies, ids, { add, team, role });
	if (quests) checkQuests(game, quests, { add, role });
}

interface Checks {
	add: Add;
	team(at: string, id: string): void;
	role(at: string, id: string): void;
}

type Election = ElectionParts['election'];

/** The deck never runs out before a track fills, and someone can always be nominated. */
function checkPolicies(
	game: ElectionParts,
	policies: NonNullable<Election['policies']>,
	cards: ReadonlySet<string>,
	{ add, team, role }: Checks
): void {
	const at = 'election.policies';
	const card = (path: string, id: string) => {
		if (!cards.has(id)) add(path, `no card “${id}”`);
	};
	for (const id of Object.keys(policies.deck)) card(`${at}.deck.${id}`, id);
	policies.tracks.forEach((track, i) => {
		const path = `${at}.tracks[${i}]`;
		card(`${path}.card`, track.card);
		track.powers?.forEach((bracket, n) => {
			if (n > 0 && bracket.upTo <= track.powers![n - 1]!.upTo) {
				add(`${path}.powers[${n}].upTo`, 'must be more than the one before');
			}
			if (bracket.spaces.length > track.length) {
				add(`${path}.powers[${n}].spaces`, `more than the track’s ${track.length}`);
			}
		});
	});
	const tracked = policies.tracks.map((t) => t.card);
	for (const id of cards) {
		if (tracked.filter((t) => t === id).length !== 1) add(`${at}.tracks`, `one for “${id}”`);
	}
	if (policies.draw < 2) add(`${at}.draw`, 'must be at least 2');
	const deck = Object.values(policies.deck).reduce((sum, n) => sum + n, 0);
	const enacted = policies.tracks.reduce((sum, t) => sum + t.length - 1, 0);
	if (deck < enacted + policies.draw) {
		add(`${at}.deck`, `must hold at least ${enacted + policies.draw} cards, or it runs out`);
	}
	if (policies.veto) card(`${at}.veto.card`, policies.veto.card);
	if (policies.electedWin) {
		role(`${at}.electedWin.role`, policies.electedWin.role);
		card(`${at}.electedWin.card`, policies.electedWin.card);
	}
	if (policies.killedWin) {
		role(`${at}.killedWin.role`, policies.killedWin.role);
		team(`${at}.killedWin.alignment`, policies.killedWin.alignment);
	}
	const limit = game.election.leaderLimitAbove;
	for (let players = game.setup.min; players <= game.setup.max; players++) {
		const powers = policies.tracks.flatMap((t) => {
			const bracket = t.powers?.find((p) => players <= p.upTo) ?? t.powers?.at(-1);
			return bracket?.spaces ?? [];
		});
		const count = (power: string) => powers.filter((p) => p === power).length;
		for (let alive = players; alive >= players - count('execute'); alive--) {
			// Never the leader, nor under term limits the last partner and perhaps the last leader.
			const barred = 1 + (limit === undefined ? 0 : alive > limit ? 2 : 1);
			// Each player is investigated once, and never by themselves.
			if (alive <= barred || alive - 1 < count('investigate')) {
				add(`${at}.tracks`, `at ${players} players, ${alive} alive leaves nobody to choose`);
				break;
			}
		}
	}
}

/** Every quest can be played and won or lost, and one side always wins enough of them. */
function checkQuests(
	game: ElectionParts,
	quests: NonNullable<Election['quests']>,
	{ add, role }: Omit<Checks, 'team'>
): void {
	const at = 'election.quests';
	if (game.alignments.length !== 2) add('alignments', 'a game of quests has two sides');
	if (quests.cards.filter((c) => c.fails).length !== 1 || quests.cards.length !== 2) {
		add(`${at}.cards`, 'must be two, one of which fails the quest');
	}
	for (const { id } of game.alignments) {
		if (!quests.cards.some((c) => !c.playedBy || c.playedBy.includes(id))) {
			add(`${at}.cards`, `“${id}” has no card to play`);
		}
	}
	const more = quests.moreFails;
	for (let players = game.setup.min; players <= game.setup.max; players++) {
		const path = `${at}.sizes.${players}`;
		const sizes = quests.sizes[players];
		if (!sizes) {
			add(path, 'missing');
			continue;
		}
		if (sizes.length !== quests.wins * 2 - 1) {
			add(path, `must be ${quests.wins * 2 - 1} quests, so one side wins ${quests.wins}`);
		}
		sizes.forEach((size, i) => {
			if (size < 1 || size > players) add(`${path}[${i}]`, `must be 1 to ${players}`);
			if (more && more.quest === i + 1 && players >= more.from && more.fails > size) {
				add(`${at}.moreFails.fails`, `more than the ${size} players on that quest`);
			}
		});
	}
	if (quests.lastChance) {
		role(`${at}.lastChance.role`, quests.lastChance.role);
		role(`${at}.lastChance.target`, quests.lastChance.target);
	}
}

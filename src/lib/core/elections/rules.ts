/**
 * Election games as data: a leader proposes, everyone votes at once, and the chosen seats play
 * secret cards onto public tracks: Secret Hitler's government enacts policies (`policies`),
 * Avalon's team goes on quests (`quests`). A game is one file in this folder; the code names
 * no game, role or card, so a Workshop author can build another game of this shape from the
 * same parts.
 *
 * Mechanics only come from each game's published rules (`source`); its text and art are not
 * copied. Names are the game's own (Trevor, 2026-12-17: "there is no need to rename or make
 * fake names").
 */
import avalon from './avalon.json' with { type: 'json' };
import secretHitler from './secret-hitler.json' with { type: 'json' };

/** A power a full track space hands the leader. */
export type Power = 'investigate' | 'special-election' | 'peek' | 'execute';

export interface TeamRule {
	id: string;
	name: string;
	/** Which team colour it wears: good blue or evil red. */
	side: 'good' | 'evil';
}

export interface RoleRule {
	id: string;
	name: string;
	team: string;
	/** The roles this role learns at the start (which seats hold them). */
	sees?: string[];
	/** It learns them only while the table has at most this many players. */
	seesUpTo?: number;
	/** What it learns of them: each one's role (the default), or only their team. */
	seesAs?: 'role' | 'team';
}

/** A card a seat plays or a government enacts. */
export interface CardRule {
	id: string;
	name: string;
	team: string;
	/** Only seats on these teams may play it (a quest's Fail); anyone when absent. */
	playedBy?: string[];
	/** One of these played sinks a quest (`quests.moreFails` may ask for more). */
	fails?: boolean;
}

/** A track: how many of a card fill it, and the power each space gives at a table size. */
export interface TrackRule {
	card: string;
	length: number;
	/** By table size, smallest first: a table of at most `upTo` players uses `spaces`. */
	powers?: { upTo: number; spaces: (Power | null)[] }[];
}

export interface ElectionRules {
	id: string;
	name: string;
	version: number;
	source: string;
	players: { min: number; max: number };
	teams: TeamRule[];
	roles: RoleRule[];
	/** The roles dealt at each table size, by role id. */
	deal: Record<string, Record<string, number>>;
	/** The game's own words for its parts; `round` holds `{number}`. */
	words: {
		leader: string;
		/** A nominated seat: the partner, or a team member. */
		partner: string;
		/** The same as a mark on a seat, where room is short. */
		partnerShort: string;
		yes: string;
		no: string;
		round: string;
		failTrack: string;
		/** The fail track's name where room is short (the count in a phone's ring). */
		failShort: string;
	};
	election: {
		/**
		 * Term limits: the last elected partner can't be nominated, nor the last elected leader
		 * while more than this many live. No term limits when absent.
		 */
		leaderLimitAbove?: number;
		/** Failed elections in a row that enact the top card, or win for `failLimitWins`. */
		failLimit: number;
		/** At the fail limit this team wins, instead of the top card being enacted. */
		failLimitWins?: string;
	};
	/** A government of a leader and one partner enacts policies from a deck. */
	policies?: {
		cards: CardRule[];
		deck: Record<string, number>;
		/** Cards the leader draws: discards one, passes the rest to the partner. */
		draw: number;
		tracks: TrackRule[];
		/** From this many of `card` enacted, the partner may ask to veto. */
		veto?: { card: string; from: number };
		/** This role elected partner, once `from` of `card` are enacted, wins for its team. */
		electedWin?: { role: string; card: string; from: number };
		/** This role killed wins for `team`. */
		killedWin?: { role: string; team: string };
	};
	/** A team the leader picks (the leader may be on it) plays one card each on a quest. */
	quests?: {
		cards: CardRule[];
		/** The team on each quest, by table size. */
		sizes: Record<string, number[]>;
		/** Quest number `quest` (from 1) needs `fails` fail cards at tables of `from` or more. */
		moreFails?: { quest: number; from: number; fails: number };
		/** Quests a card's team must win. */
		wins: number;
		/** Once the other team wins its quests, this role names a seat; naming `target` wins. */
		lastChance?: { role: string; target: string };
	};
}

export const ELECTION_GAMES: readonly ElectionRules[] = [
	secretHitler as ElectionRules,
	avalon as ElectionRules
];

export function electionRules(id: string): ElectionRules | undefined {
	return ELECTION_GAMES.find((game) => game.id === id);
}

export const roleOf = (rules: ElectionRules, id: string): RoleRule | undefined =>
	rules.roles.find((role) => role.id === id);

export const teamOf = (rules: ElectionRules, id: string): TeamRule | undefined =>
	rules.teams.find((team) => team.id === id);

/** The cards this game plays: its policies or its quest cards. */
export const cardsOf = (rules: ElectionRules): CardRule[] =>
	rules.policies?.cards ?? rules.quests?.cards ?? [];

/** Each card's track: how many of it the board holds, which fill wins for its team. */
export function tracksOf(rules: ElectionRules): { card: string; length: number }[] {
	if (rules.policies) return rules.policies.tracks;
	const wins = rules.quests?.wins ?? 0;
	return cardsOf(rules).map((card) => ({ card: card.id, length: wins }));
}

/** Each quest's team size and the fail cards that sink it, at this table size. */
export function questsAt(rules: ElectionRules, players: number): { size: number; fails: number }[] {
	const quests = rules.quests;
	const more = quests?.moreFails;
	return (quests?.sizes[String(players)] ?? []).map((size, i) => ({
		size,
		fails: more && i + 1 === more.quest && players >= more.from ? more.fails : 1
	}));
}

/** The power the space just filled on a track gives at this table size, if any. */
export function powerAt(
	rules: ElectionRules,
	card: string,
	filled: number,
	players: number
): Power | undefined {
	const track = rules.policies?.tracks.find((t) => t.card === card);
	const bracket = track?.powers?.find((p) => players <= p.upTo) ?? track?.powers?.at(-1);
	return bracket?.spaces[filled - 1] ?? undefined;
}

/** Each space's power on a track at this table size, for the board. */
export function trackPowers(rules: ElectionRules, card: string, players: number): (Power | null)[] {
	const track = rules.policies?.tracks.find((t) => t.card === card);
	const bracket = track?.powers?.find((p) => players <= p.upTo) ?? track?.powers?.at(-1);
	return Array.from({ length: track?.length ?? 0 }, (_, i) => bracket?.spaces[i] ?? null);
}

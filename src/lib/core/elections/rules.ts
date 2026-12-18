/**
 * Election games as data: a leader proposes, everyone votes at once, and the elected
 * government plays secret cards onto public tracks (Secret Hitler; Avalon's quests follow on
 * the same rounds). A game is one file in this folder; the code names no game, role or card,
 * so a Workshop author can build another game of this shape from the same parts.
 *
 * Mechanics only come from each game's published rules (`source`); its text and art are not
 * copied. Names are the game's own (Trevor, 2026-12-17: "there is no need to rename or make
 * fake names").
 */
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
		partner: string;
		yes: string;
		no: string;
		round: string;
		failTrack: string;
		/** The fail track's name where room is short (the pane's count). */
		failShort: string;
	};
	election: {
		/** The last elected leader can't be the partner while more than this many live. */
		leaderLimitAbove: number;
		/** Failed elections in a row that enact the top card. */
		failLimit: number;
	};
	policies: {
		cards: { id: string; name: string; team: string }[];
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
}

export const ELECTION_GAMES: readonly ElectionRules[] = [secretHitler as ElectionRules];

export function electionRules(id: string): ElectionRules | undefined {
	return ELECTION_GAMES.find((game) => game.id === id);
}

export const roleOf = (rules: ElectionRules, id: string): RoleRule | undefined =>
	rules.roles.find((role) => role.id === id);

export const teamOf = (rules: ElectionRules, id: string): TeamRule | undefined =>
	rules.teams.find((team) => team.id === id);

/** The power the space just filled on a track gives at this table size, if any. */
export function powerAt(
	rules: ElectionRules,
	card: string,
	filled: number,
	players: number
): Power | undefined {
	const track = rules.policies.tracks.find((t) => t.card === card);
	const bracket = track?.powers?.find((p) => players <= p.upTo) ?? track?.powers?.at(-1);
	return bracket?.spaces[filled - 1] ?? undefined;
}

/** Each space's power on a track at this table size, for the board. */
export function trackPowers(rules: ElectionRules, card: string, players: number): (Power | null)[] {
	const track = rules.policies.tracks.find((t) => t.card === card);
	const bracket = track?.powers?.find((p) => players <= p.upTo) ?? track?.powers?.at(-1);
	return Array.from({ length: track?.length ?? 0 }, (_, i) => bracket?.spaces[i] ?? null);
}

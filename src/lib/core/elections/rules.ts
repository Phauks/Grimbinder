/**
 * Election games as data: a leader proposes, everyone votes at once, and the chosen seats play
 * secret cards onto public tracks: a government enacts policies (`policies`), or a team plays
 * quests (`quests`). The app brings no game of this kind (Trevor, 2026-12-23: "All games are
 * workshop items"): each is a file from the Library, read by the same checks as every game
 * (`read-election.ts`), and the code names no game, role or card.
 */
import type { ElectionParts, ElectionRules } from '#lib/core/data/ruleset/read-election.ts';
import type { POWERS } from '#lib/core/data/ruleset/election-parts.ts';

export type { ElectionRules };

/** A power a full track space hands the leader. */
export type Power = Exclude<(typeof POWERS)[number], 'none'>;

type RoleRule = ElectionRules['types'][number];
type TeamRule = ElectionRules['alignments'][number];
/** A card a seat plays or a government enacts. */
type CardRule = NonNullable<ElectionRules['election']['policies']>['cards'][number];
type Space = (typeof POWERS)[number] | undefined;

export const roleOf = (rules: ElectionParts, id: string): RoleRule | undefined =>
	rules.types.find((role) => role.id === id);

export const teamOf = (rules: ElectionParts, id: string): TeamRule | undefined =>
	rules.alignments.find((team) => team.id === id);

/** The cards this game plays: its policies or its quest cards. */
export const cardsOf = ({ election }: ElectionParts): readonly CardRule[] =>
	election.policies?.cards ?? election.quests?.cards ?? [];

/** Each card's track: how many of it the board holds, which fill wins for its team. */
export function tracksOf(rules: ElectionParts): readonly { card: string; length: number }[] {
	const { policies, quests } = rules.election;
	if (policies) return policies.tracks;
	return cardsOf(rules).map((card) => ({ card: card.id, length: quests?.wins ?? 0 }));
}

/** Each quest's team size and the fail cards that sink it, at this table size. */
export function questsAt(rules: ElectionParts, players: number): { size: number; fails: number }[] {
	const quests = rules.election.quests;
	const more = quests?.moreFails;
	return (quests?.sizes[players] ?? []).map((size, i) => ({
		size,
		fails: more && i + 1 === more.quest && players >= more.from ? more.fails : 1
	}));
}

/** The spaces of a card's track at this table size. */
function spacesAt(rules: ElectionParts, card: string, players: number): readonly Space[] {
	const powers = rules.election.policies?.tracks.find((t) => t.card === card)?.powers;
	return (powers?.find((p) => players <= p.upTo) ?? powers?.at(-1))?.spaces ?? [];
}

const powerOf = (space: Space): Power | undefined => (space === 'none' ? undefined : space);

/** The power the space just filled on a track gives at this table size, if any. */
export const powerAt = (
	rules: ElectionRules,
	card: string,
	filled: number,
	players: number
): Power | undefined => powerOf(spacesAt(rules, card, players)[filled - 1]);

/** Each space's power on a track at this table size, for the board. */
export function trackPowers(rules: ElectionParts, card: string, players: number): (Power | null)[] {
	const track = rules.election.policies?.tracks.find((t) => t.card === card);
	const spaces = spacesAt(rules, card, players);
	return Array.from({ length: track?.length ?? 0 }, (_, i) => powerOf(spaces[i]) ?? null);
}

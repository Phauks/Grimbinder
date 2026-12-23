/**
 * Changes to an election game being written (the Game designer, Trevor, 2026-12-22: "Edit on
 * the game's own tracks"), each taking the game's parts and giving them back changed. A change
 * to one part carries to those that follow from it, so the game still deals and plays: another
 * player count gets a row to deal and its quests, a role taken out leaves its seats to another.
 */
import type { ElectionParts } from '#lib/core/data/ruleset/read-election.ts';
import { ELECTION_PARTS, type POWERS } from '#lib/core/data/ruleset/election-parts.ts';
import {
	countsBetween,
	nearestCount,
	newId,
	without,
	withoutDealt,
	withSetting
} from '#lib/core/modes/table-edit.ts';
import { ELECTION_GAMES, electionRules } from './rules.ts';
import { filled } from '#lib/core/data/fill-spec.ts';
import { isObject } from '#lib/core/data/validate.ts';

type Election = ElectionParts['election'];
export type Policies = NonNullable<Election['policies']>;
export type Quests = NonNullable<Election['quests']>;
type Track = Policies['tracks'][number];
export type SpacePower = (typeof POWERS)[number];

/** A game's parts as far as they are written, the rest left blank (`filled`). */
export function draftParts(game: unknown): ElectionParts {
	const own = isObject(game) ? game : {};
	return {
		alignments: filled(ELECTION_PARTS.alignments.spec, own.alignments),
		types: filled(ELECTION_PARTS.types.spec, own.types),
		setup: filled(ELECTION_PARTS.setup.spec, own.setup),
		election: filled(ELECTION_PARTS.election.spec, own.election)
	};
}

/** One of the app's games of elections as a new game's parts, to change from there. */
export function startingParts(id: string): ElectionParts {
	const { alignments, types, setup, election } = electionRules(id) ?? ELECTION_GAMES[0]!;
	return structuredClone({ alignments, types, setup, election });
}

const withElection = (game: ElectionParts, election: Election): ElectionParts => ({
	...game,
	election
});
const withPolicies = (game: ElectionParts, policies: Policies): ElectionParts =>
	withElection(game, { ...game.election, policies });
const withQuests = (game: ElectionParts, quests: Quests): ElectionParts =>
	withElection(game, { ...game.election, quests });

// Teams and roles.

/** Whether anything in the game is on this team, so it can't be taken out. */
export function teamUsed({ types, election }: ElectionParts, id: string): boolean {
	const cards = (election.policies ?? election.quests)?.cards ?? [];
	return (
		types.some((role) => role.alignment === id) ||
		cards.some((card) => card.alignment === id || card.playedBy?.includes(id)) ||
		election.failLimitWins === id ||
		election.policies?.killedWin?.alignment === id
	);
}

/** Without a role: its seats go to another of its team, or the first role left. */
export function withoutRole(game: ElectionParts, id: string): ElectionParts {
	const gone = game.types.find((role) => role.id === id);
	const types = game.types
		.filter((role) => role.id !== id)
		.map((role) => {
			if (!role.sees?.includes(id)) return role;
			const sees = role.sees.filter((seen) => seen !== id);
			return withSetting(role, 'sees', sees.length ? sees : undefined);
		});
	const heir = (types.find((role) => role.alignment === gone?.alignment) ?? types[0])?.id;
	const counts = withoutDealt(game.setup.counts, id, heir);
	const { policies, quests } = game.election;
	let election = game.election;
	if (policies) {
		let next = policies;
		if (next.electedWin?.role === id) next = withSetting(next, 'electedWin', undefined);
		if (next.killedWin?.role === id) next = withSetting(next, 'killedWin', undefined);
		election = { ...election, policies: next };
	}
	const chance = quests?.lastChance;
	if (quests && chance && (chance.role === id || chance.target === id))
		election = { ...election, quests: withSetting(quests, 'lastChance', undefined) };
	return { ...game, types, setup: { ...game.setup, counts }, election };
}

// The table sizes it deals for.

/**
 * Played by from `min` to `max` players. A new count deals as the nearest one with a player
 * more or fewer of its commonest role, and goes on that count's quests.
 */
export function withPlayers(game: ElectionParts, min: number, max: number): ElectionParts {
	const { setup } = game;
	const quests = game.election.quests;
	const counts = countsBetween(setup.counts, min, max);
	const sizes: Record<string, readonly number[]> = {};
	for (let players = min; quests && players <= max; players++) {
		const from = nearestCount(setup.counts, players);
		sizes[players] =
			quests.sizes[players] ??
			(quests.sizes[from] ?? []).map((size) => Math.min(Math.max(size, 1), players));
	}
	const next: ElectionParts = { ...game, setup: { ...setup, min, max, counts } };
	if (quests) return withQuests(next, { ...quests, sizes });
	const { policies } = game.election;
	if (!policies) return next;
	// The last powers are for the biggest table.
	return withPolicies(next, {
		...policies,
		tracks: policies.tracks.map((track) => {
			const last = track.powers?.at(-1);
			if (!track.powers || last?.upTo !== setup.max) return track;
			return withPowers(
				track,
				[...track.powers.slice(0, -1), { ...last, upTo: max }].filter(
					(p, i, all) => i === all.length - 1 || p.upTo < max
				)
			);
		})
	});
}

// Cards, and the tracks they fill.

/** Tables of these many players share the same powers. */
export interface TableSize {
	from: number;
	to: number;
}

/** The table sizes the tracks' powers change at, from the fewest players to the most. */
export function tableSizes({ setup, election }: ElectionParts): TableSize[] {
	const ends = (election.policies?.tracks ?? []).flatMap((t) => t.powers ?? []).map((p) => p.upTo);
	const within = [...new Set(ends)].filter((n) => n >= setup.min && n < setup.max);
	const tops = [...within.sort((a, b) => a - b), setup.max];
	return tops.map((to, i) => ({ from: i === 0 ? setup.min : tops[i - 1]! + 1, to }));
}

/** A track's powers at this table size, as `spacesAt` plays them. */
const spacesFor = (track: Track, players: number): readonly SpacePower[] =>
	(track.powers?.find((p) => players <= p.upTo) ?? track.powers?.at(-1))?.spaces ?? [];

/** A track with these powers, less the spaces at the end that give nothing. */
function withPowers(track: Track, powers: NonNullable<Track['powers']>): Track {
	const trimmed = powers.map(({ upTo, spaces }) => {
		// The last space wins, so it hands out nothing.
		const kept = spaces.slice(0, track.length - 1);
		while (kept.at(-1) === 'none') kept.pop();
		return { upTo, spaces: kept };
	});
	const none = trimmed.length < 2 && trimmed.every((p) => p.spaces.length === 0);
	return withSetting(track, 'powers', none ? undefined : trimmed);
}

/** The powers change past each of these player counts, each new size keeping what it played. */
export function withTableSizes(game: ElectionParts, ends: readonly number[]): ElectionParts {
	const { policies } = game.election;
	if (!policies) return game;
	const { min, max } = game.setup;
	const tops = [...ends.filter((n) => n >= min && n < max).sort((a, b) => a - b), max];
	const anyPowers = policies.tracks.some((t) => t.powers);
	return withPolicies(game, {
		...policies,
		tracks: policies.tracks.map((track) =>
			// A track that never hands out a power needs no sizes, unless none does.
			anyPowers && !track.powers
				? track
				: withPowers(
						track,
						tops.map((upTo) => ({ upTo, spaces: spacesFor(track, upTo) }))
					)
		)
	});
}

/** The power a track's space hands out at tables of this size. */
export function withSpacePower(
	game: ElectionParts,
	card: string,
	space: number,
	size: TableSize,
	power: SpacePower
): ElectionParts {
	const { policies } = game.election;
	if (!policies) return game;
	const sizes = tableSizes(game);
	return withPolicies(game, {
		...policies,
		tracks: policies.tracks.map((track) => {
			if (track.card !== card) return track;
			return withPowers(
				track,
				sizes.map(({ to }) => {
					const spaces = Array.from(
						{ length: track.length },
						(_, i) => spacesFor(track, to)[i] ?? 'none'
					);
					if (to === size.to) spaces[space] = power;
					return { upTo: to, spaces };
				})
			);
		})
	});
}

/** A track of another length: what sat past its new end goes with it. */
export function withTrackLength(game: ElectionParts, card: string, length: number): ElectionParts {
	const { policies } = game.election;
	if (!policies) return game;
	let next: Policies = {
		...policies,
		tracks: policies.tracks.map((track) =>
			track.card === card ? withPowers({ ...track, length }, track.powers ?? []) : track
		)
	};
	const past = (at: { card: string; from: number } | undefined) =>
		at?.card === card && at.from >= length;
	if (past(next.veto)) next = withSetting(next, 'veto', undefined);
	if (past(next.electedWin)) next = withSetting(next, 'electedWin', undefined);
	return withPolicies(game, next);
}

/** The space, from 1, a veto opens at; nowhere when undefined. */
export function withVeto(
	game: ElectionParts,
	at: { card: string; from: number } | undefined
): ElectionParts {
	const { policies } = game.election;
	return policies ? withPolicies(game, withSetting(policies, 'veto', at)) : game;
}

/** The role whose election wins, and the space it counts from; none when undefined. */
export function withElectedWin(
	game: ElectionParts,
	win: Policies['electedWin'] | undefined
): ElectionParts {
	const { policies } = game.election;
	return policies ? withPolicies(game, withSetting(policies, 'electedWin', win)) : game;
}

/** How long a new card's track is, and how many of it go in the deck. */
const NEW_CARD = { length: 5, deck: 6 };

export function withCard(game: ElectionParts, name: string, alignment: string): ElectionParts {
	const { policies } = game.election;
	if (!policies) return game;
	const id = newId(name, policies.cards);
	return withPolicies(game, {
		...policies,
		cards: [...policies.cards, { id, name, alignment }],
		deck: { ...policies.deck, [id]: NEW_CARD.deck },
		tracks: [...policies.tracks, { card: id, length: NEW_CARD.length }]
	});
}

/** Without a card, its track, and whatever counts it. */
export function withoutCard(game: ElectionParts, id: string): ElectionParts {
	const { policies } = game.election;
	if (!policies) return game;
	let next: Policies = {
		...policies,
		cards: policies.cards.filter((card) => card.id !== id),
		deck: without(policies.deck, id),
		tracks: policies.tracks.filter((track) => track.card !== id)
	};
	if (next.veto?.card === id) next = withSetting(next, 'veto', undefined);
	if (next.electedWin?.card === id) next = withSetting(next, 'electedWin', undefined);
	return withPolicies(game, next);
}

// Quests.

/** A side wins at this many quests, so there are twice as many less one. */
export function withQuestWins(game: ElectionParts, wins: number): ElectionParts {
	const { quests } = game.election;
	if (!quests) return game;
	const count = wins * 2 - 1;
	const next: Quests = {
		...quests,
		wins,
		sizes: Object.fromEntries(
			Object.entries(quests.sizes).map(([players, sizes]) => [
				players,
				Array.from({ length: count }, (_, i) => sizes[i] ?? sizes.at(-1) ?? 1)
			])
		)
	};
	return withQuests(
		game,
		(next.moreFails?.quest ?? 0) > count ? withSetting(next, 'moreFails', undefined) : next
	);
}

export function withQuestSize(
	game: ElectionParts,
	players: number,
	quest: number,
	size: number
): ElectionParts {
	const { quests } = game.election;
	if (!quests) return game;
	const sizes = (quests.sizes[players] ?? []).map((n, i) => (i === quest ? size : n));
	return withQuests(game, { ...quests, sizes: { ...quests.sizes, [players]: sizes } });
}

/** The one quest that needs more than one failing card; none when undefined. */
export function withMoreFails(
	game: ElectionParts,
	more: Quests['moreFails'] | undefined
): ElectionParts {
	const { quests } = game.election;
	return quests ? withQuests(game, withSetting(quests, 'moreFails', more)) : game;
}

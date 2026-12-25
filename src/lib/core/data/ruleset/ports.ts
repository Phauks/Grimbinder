/**
 * What the rules read from a ruleset's ports (types.ts). Each function answers for whichever
 * module the ruleset names, so the rules never ask which game is being played.
 */
import { rowAt } from './deal-counts.ts';
import type { AlignmentId, Ruleset, Word } from './types.ts';
import type { TypeRole } from './parts/types.ts';
import { CHARACTER_TYPES, type CharacterType } from '#lib/core/data/types.ts';

/** The players a ruleset's setup deals characters to: its smallest and largest table. */
export function dealtRange(ruleset: Ruleset): { min: number; max: number } {
	return { min: ruleset.setup.min, max: ruleset.setup.max };
}

/**
 * How a type's characters come into the game: dealt from the bag, joining beyond the table, or
 * a rule beside the game (`TypeRole`). Undefined for a type the game doesn't have.
 */
export function typeRole(ruleset: Ruleset, type: string | undefined): TypeRole | undefined {
	const entry = ruleset.types.find((t) => t.id === type);
	return entry && (entry.role ?? 'dealt');
}

/**
 * Whether players beyond the table join as extra players with characters of their own, as
 * Blood on the Clocktower's Travellers do (https://wiki.bloodontheclocktower.com/Travellers):
 * only a game with a type that joins has them.
 */
export function joinsBeyondTable(ruleset: Ruleset): boolean {
	return ruleset.types.some((t) => t.role === 'joins');
}

/** Whether characters of `type` join beyond the table in this game (`typeRole`). */
export function joinsGame(ruleset: Ruleset, type: string | undefined): boolean {
	return typeRole(ruleset, type) === 'joins';
}

/** Whether `type` is one of the game's rules, held on the game and never seated (Fabled, Loric). */
export function isRuleType(ruleset: Ruleset, type: string | undefined): boolean {
	return typeRole(ruleset, type) === 'rule';
}

/**
 * Whether the bag never deals `type`'s characters: they join beyond the table (Travellers) or
 * are the game's rules (Fabled and Loric), so any script's may come into a game.
 */
export function outsideTheBag(ruleset: Ruleset, type: string | undefined): boolean {
	const role = typeRole(ruleset, type);
	return role === 'joins' || role === 'rule';
}

/**
 * How many players a game can start with: its table, and up to `beyond` when players past the
 * table join as Travellers (`joinsBeyondTable`).
 */
export function playerRange(ruleset: Ruleset, beyond: number): { min: number; max: number } {
	const table = dealtRange(ruleset);
	return {
		min: table.min,
		max: joinsBeyondTable(ruleset) ? Math.max(table.max, beyond) : table.max
	};
}

/**
 * How many of each dealt type `players` are dealt, or undefined past the game's fewest and most
 * players and in a game with no rules for it, where the host picks them. Where the host picks
 * within a range, the fewest (`spansAt` has both).
 */
export function setupCounts(
	ruleset: Ruleset,
	players: number
): Readonly<Record<string, number>> | undefined {
	const row = rowAt(ruleset.setup, players);
	if (!row) return undefined;
	const dealt = ruleset.types.filter((t) => (t.role ?? 'dealt') === 'dealt');
	return Object.fromEntries(dealt.map(({ id }) => [id, row[id] ?? 0]));
}

/** Whether the host picks how many of each character type, with no rules for it. */
export function freeSetup(ruleset: Ruleset): boolean {
	return ruleset.setup.counts === undefined;
}

/**
 * Votes needed to put the first nominee of the day on the block: half the living, rounded up
 * (`block`), or more than half of them (`majority`). Undefined in a game with no day vote the
 * app counts (`none`).
 */
export function votesToBlock(ruleset: Ruleset, alive: number): number | undefined {
	switch (ruleset.day.kind) {
		case 'block':
			return Math.ceil(alive / 2);
		case 'majority':
			return Math.floor(alive / 2) + 1;
		case 'none':
			return undefined;
	}
}

/** One alignment's win, as the game file gives it: it wins when all of these hold. */
export interface AlignmentWin {
	alignment: AlignmentId;
	/** Every player whose character has one of these types is dead (`eliminatedTag`). */
	eliminated: string[];
	/** No more than this many players live (`aliveAtMost`). */
	aliveAtMost?: number;
	/** Its living players are at least as many as everyone else alive (`matchesOthers`). */
	matchesOthers?: true;
}

/**
 * Each alignment's win conditions, read from the game file, so the rules never assume which
 * side wins how: in Blood on the Clocktower good wins when the Demon type is gone and evil at
 * two alive; in Werewolf the wolves win once they match the villagers.
 */
export function alignmentWins(ruleset: Ruleset): AlignmentWin[] {
	return ruleset.alignments
		.filter((a) => a.win.length > 0)
		.map((a) => {
			const win: AlignmentWin = { alignment: a.id, eliminated: [] };
			for (const condition of a.win) {
				if ('eliminatedTag' in condition) win.eliminated.push(condition.eliminatedTag);
				else if ('aliveAtMost' in condition) win.aliveAtMost = condition.aliveAtMost;
				else win.matchesOthers = true;
			}
			return win;
		});
}

/**
 * How many players live in the game's final round before a side wins at few alive: 3 in Blood
 * on the Clocktower, whose evil team wins at just 2 alive (`aliveAtMost`), so its final 3 is the
 * last day good can still win. Undefined in a game with no such end.
 */
export function finalAlive(ruleset: Ruleset): number | undefined {
	const most = alignmentWins(ruleset).flatMap((w) =>
		w.aliveAtMost === undefined ? [] : [w.aliveAtMost]
	);
	return most.length === 0 ? undefined : Math.max(...most) + 1;
}

/** Whether some alignment learns its own players at the start (`informed`). */
export function teamLearnsItself(ruleset: Ruleset): boolean {
	return ruleset.alignments.some((a) => a.informed);
}

/**
 * The fewest players at which a team learns its own players at the start: 7 in Blood on the
 * Clocktower, whose evil team learns each other only from 7 players
 * (https://wiki.bloodontheclocktower.com/Teensyville); 0 in a game whose informed team always
 * does (`informedFrom` left out).
 */
export function teamInfoFrom(ruleset: Ruleset): number {
	const from = ruleset.alignments.filter((a) => a.informed).map((a) => a.informedFrom ?? 0);
	return from.length === 0 ? 0 : Math.min(...from);
}

/** A character type's name in the ruleset's words; an unknown type reads as its id. */
export function typeWord(
	ruleset: { types: readonly ({ id: string } & Word)[] },
	type: string
): Word {
	const rule = ruleset.types.find((t) => t.id === type);
	return rule ? { one: rule.one, many: rule.many } : { one: type, many: type };
}

/** The alignment a type's characters start with, if the ruleset gives it one. */
export function startingAlignment(
	ruleset: { types: readonly { id: string; alignment?: AlignmentId }[] },
	type: string
): AlignmentId | undefined {
	return ruleset.types.find((t) => t.id === type)?.alignment;
}

/**
 * Every character type in the order the app lists them: the game's own, in its file's order,
 * then Clocktower's others, which official characters may still bring (a Fabled in Werewolf).
 */
export function typeOrder(ruleset: { types: readonly { id: string }[] }): CharacterType[] {
	const own = ruleset.types.map((t) => t.id as CharacterType);
	return [...own, ...CHARACTER_TYPES.filter((type) => !own.includes(type))];
}

/** The type whose group shows a type's characters: its own, or the one it is `shownWith`. */
export function shownTypeOf<T extends string>(ruleset: Ruleset, type: T): T {
	return (ruleset.types.find((t) => t.id === type)?.shownWith as T | undefined) ?? type;
}

/**
 * The groups the app shows, in the game's order: each type not shown with another, with every
 * type its group holds (Ultimate Werewolf's Werewolves hold the Werewolf team's other roles).
 */
export function shownGroups(ruleset: Ruleset): { type: string; members: string[] }[] {
	return ruleset.types
		.filter((t) => !t.shownWith)
		.map((t) => ({
			type: t.id,
			members: ruleset.types.filter((u) => u.id === t.id || u.shownWith === t.id).map((u) => u.id)
		}));
}

/**
 * Whether a type's kill is the game's night kill, the one character rules call the Demon's
 * (`nightKill`: Clocktower's Demon, Werewolf's Werewolves).
 */
export function isNightKillType(ruleset: Ruleset, type: CharacterType | undefined): boolean {
	return type !== undefined && ruleset.types.some((t) => t.id === type && t.nightKill === true);
}

/** Whether a type's characters start on the team of the game's night kill (`isNightKillType`). */
export function onNightKillTeam(ruleset: Ruleset, type: string): boolean {
	const team = startingAlignment(ruleset, type);
	return team !== undefined && ruleset.types.some((t) => t.nightKill && t.alignment === team);
}

/**
 * Whether a type's characters can be the bluffs the Demon is shown: dealt, and not on the
 * Demon's own team. In Clocktower that is Townsfolk and Outsiders
 * (https://wiki.bloodontheclocktower.com/Demon).
 */
export function canBluffAs(ruleset: Ruleset, type: string): boolean {
	return typeRole(ruleset, type) === 'dealt' && !onNightKillTeam(ruleset, type);
}

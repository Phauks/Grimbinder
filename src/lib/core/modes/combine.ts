/**
 * One game mode with any number of picks on top: special rules, and other game modes too
 * (Trevor, 2026-12-17: "allow stacking rules until there is potential unavoidable overlap, and
 * show storytellers the conflicts"; until then modes didn't mix). Lists join, count changes add
 * up, steps run in order (the mode's, then each pick's in the order chosen), and a part only
 * one file can set becomes a conflict when two set it differently: the earlier pick keeps it.
 * Conflicts are warnings: the Storyteller can start anyway.
 * Design: /mnt/project-files/world-cup-rules/format-design.md; stacking,
 * https://claude.ai/artifact/9n7gkcmyuvPDbMiieXGy1S.
 */
import type { GameParts } from '#lib/core/data/ruleset/types.ts';
import type {
	CombinedSetup,
	ForcedRule,
	GameMode,
	ModeSetup,
	Restrictions,
	SpecialRule
} from './types.ts';

/** Two files that can't sensibly be played together, and the part they disagree on. */
export interface RuleConflict {
	/** The mode's or rule's ids, the earlier one first. */
	ids: [string, string];
	/**
	 * The part both set differently, `rules.<part>` for a part of both rules blocks, or
	 * `game.<part>` for a part of the game both change; absent when a rule lists the other in
	 * `conflictsWith`.
	 */
	part?: keyof CombinedSetup | `rules.${string}` | `game.${string}`;
}

/** What can go on top of a game's mode: a special rule, or another game mode. */
export type StackedPick = GameMode | SpecialRule;

export interface Combined {
	setup: CombinedSetup;
	/** The parts of the game the mode and picks change, each the earliest file's. */
	game?: Partial<GameParts>;
	conflicts: RuleConflict[];
}

/**
 * Parts with one answer per game: a second, different answer is a conflict. The whole-game
 * setup are here too (Trevor, 2026-11-01), though only a game mode sets them (`fileKind`).
 */
const SINGLE = [
	'pool',
	'counts',
	'assignment',
	'towns',
	'betweenGames',
	'setupModifiers',
	'duplicates',
	'bluffs',
	'winConditions',
	'participants',
	'travellers',
	'seats',
	'deaths',
	'privateMessages'
] as const satisfies readonly (keyof CombinedSetup)[];

/** Parts that are lists: every file's items, in order. */
const LISTS = [
	'ruleChanges',
	'information',
	'daySteps',
	'text'
] as const satisfies readonly (keyof CombinedSetup)[];

export function combineRules(mode: GameMode, rules: readonly StackedPick[]): Combined {
	const setup: CombinedSetup = { ...mode.setup };
	const conflicts: RuleConflict[] = [];
	// Who set each single-answer part, for naming a conflict.
	const setBy = new Map<keyof CombinedSetup, string>();
	for (const key of SINGLE)
		if (mode.setup[key as keyof ModeSetup] !== undefined) setBy.set(key, mode.id);

	for (const rule of rules) {
		const add: CombinedSetup = rule.setup;
		for (const key of SINGLE) {
			const value = add[key];
			if (value === undefined) continue;
			const current = setup[key];
			// A mode's pool of plain script is the chosen script, which a rule's pool may add to.
			const plain = key === 'pool' && setup.pool?.kind === 'script';
			if (current === undefined || plain) {
				Object.assign(setup, { [key]: value });
				setBy.set(key, rule.id);
			} else if (!same(current, value)) {
				conflicts.push({ ids: [setBy.get(key) ?? mode.id, rule.id], part: key });
			}
		}
		for (const key of LISTS) {
			const items = add[key];
			if (items?.length) Object.assign(setup, { [key]: [...(setup[key] ?? []), ...items] });
		}
		if (add.restricted) setup.restricted = joinRestrictions(setup.restricted, add.restricted);
		if (add.forced) setup.forced = joinForced(setup.forced, add.forced);
	}

	// Rules blocks stay each file's own (a rule source each, `rules/rule-sources.ts`), but two that set
	// one part differently can't both have their way.
	const ruleSetBy = new Map<string, { id: string; value: unknown }>();
	for (const file of [mode, ...rules])
		for (const [key, value] of Object.entries(file.rules ?? {})) {
			const earlier = ruleSetBy.get(key);
			if (!earlier) ruleSetBy.set(key, { id: file.id, value });
			else if (!same(earlier.value, value))
				conflicts.push({ ids: [earlier.id, file.id], part: `rules.${key}` });
		}

	// A part of the game (`game`, a mode's only) is one answer per game too.
	let game: Partial<GameParts> | undefined;
	const gameSetBy = new Map<string, string>();
	for (const file of [mode, ...rules]) {
		if (file.kind === 'special-rule' || !file.game) continue;
		for (const [key, value] of Object.entries(file.game)) {
			if (value === undefined) continue;
			const earlier = gameSetBy.get(key);
			if (earlier === undefined) {
				game = { ...game, [key]: value };
				gameSetBy.set(key, file.id);
			} else if (!same(game?.[key as keyof GameParts], value))
				conflicts.push({ ids: [earlier, file.id], part: `game.${key}` });
		}
	}

	const chosen = [mode, ...rules];
	for (const file of chosen) {
		const listed = [...(file.conflictsWith?.modes ?? []), ...(file.conflictsWith?.rules ?? [])];
		for (const other of chosen) {
			if (other === file || !listed.includes(other.id)) continue;
			const ids: [string, string] =
				chosen.indexOf(other) < chosen.indexOf(file) ? [other.id, file.id] : [file.id, other.id];
			if (!conflicts.some((c) => !c.part && c.ids[0] === ids[0] && c.ids[1] === ids[1]))
				conflicts.push({ ids });
		}
	}
	return { setup, ...(game ? { game } : {}), conflicts };
}

function same(a: unknown, b: unknown): boolean {
	return JSON.stringify(a) === JSON.stringify(b);
}

const union = <T>(a: readonly T[] | undefined, b: readonly T[] | undefined): T[] | undefined =>
	a || b ? [...new Set([...(a ?? []), ...(b ?? [])])] : undefined;

function joinRestrictions(a: Restrictions | undefined, b: Restrictions): Restrictions {
	if (!a) return b;
	const onlyFor = [...(a.onlyFor ?? []), ...(b.onlyFor ?? [])].filter(
		(o, i, all) => all.findIndex((x) => x.characterId === o.characterId) === i
	);
	return {
		...a,
		banned: union(a.banned, b.banned) ?? [],
		...(a.notChoosable || b.notChoosable
			? { notChoosable: union(a.notChoosable, b.notChoosable) }
			: {}),
		...(a.onlyFor || b.onlyFor ? { onlyFor } : {})
	};
}

function joinForced(a: ForcedRule | undefined, b: ForcedRule): ForcedRule {
	if (!a) return b;
	const homebrew = [...(a.homebrew ?? []), ...(b.homebrew ?? [])].filter(
		(h, i, all) => all.findIndex((x) => x.url === h.url) === i
	);
	return {
		...a,
		inPlay: union(a.inPlay, b.inPlay) ?? [],
		...(a.onScript || b.onScript ? { onScript: union(a.onScript, b.onScript) } : {}),
		...(a.ruleCharacters || b.ruleCharacters
			? { ruleCharacters: union(a.ruleCharacters, b.ruleCharacters) }
			: {}),
		...(a.homebrew || b.homebrew ? { homebrew } : {})
	};
}

/**
 * The mode as the game plays it: its setup and game parts with the picks folded in (conflicts
 * aside).
 */
export function withRules(
	mode: GameMode,
	rules: readonly StackedPick[]
): GameMode & { setup: CombinedSetup } {
	if (!rules.length) return mode;
	const { setup, game } = combineRules(mode, rules);
	return { ...mode, setup, ...(game ? { game } : {}) };
}

/** A built-in pick a file can't be played with as it stands, and the parts they both set. */
export interface Clash {
	with: StackedPick;
	parts: NonNullable<RuleConflict['part']>[];
	/** One lists the other in `conflictsWith`. */
	listed: boolean;
}

/**
 * The picks among `others` that conflict with `pick` when both go on `base` (the Game designer
 * lists them, so an author sees what their file overlaps before sharing it).
 */
export function clashes(
	base: GameMode,
	pick: StackedPick,
	others: readonly StackedPick[]
): Clash[] {
	return others.flatMap((other) => {
		if (other.id === pick.id) return [];
		const found = combineRules(base, [pick, other]).conflicts.filter(
			(c) => c.ids.includes(pick.id) && c.ids.includes(other.id)
		);
		if (!found.length) return [];
		const parts = found.flatMap((c) => (c.part ? [c.part] : []));
		return [{ with: other, parts, listed: found.some((c) => !c.part) }];
	});
}

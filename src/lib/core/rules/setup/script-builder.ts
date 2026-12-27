/**
 * Building a script (the Script builder page, Trevor 2026-10-16): official characters by id,
 * and homebrew characters (from the BotC Homebrew Wiki, 2026-10-17) as the full objects their
 * source wrote, unchanged.
 *
 * Order: TPI's Sort Order (`sortByStandardOrder`), as on official scripts. Output is TPI's
 * script format, so it loads, saves and shares like any other script.
 */
import { builderRuleset } from '#lib/core/data/game-characters.ts';
import { libraryGame } from '#lib/core/data/ruleset/moved-games.ts';
import { typeOrder } from '#lib/core/data/ruleset/ports.ts';
import type { MadeFonts } from '#lib/core/data/fonts.ts';
import type { GameData } from '#lib/core/data/game-data.ts';
import { sortByStandardOrder } from '#lib/core/data/sort-order.ts';
import {
	CHARACTER_TYPES,
	type CharacterId,
	type CharacterType,
	type ScriptMeta
} from '#lib/core/data/types.ts';
import { scriptRules } from '#lib/core/data/script-rules.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import type { GameMode } from '#lib/core/modes/types.ts';

/** A homebrew character in TPI's script format (`id`, `name`, `team`, `ability`, ...). */
export type HomebrewEntry = Readonly<Record<string, unknown>>;
export type HomebrewEntries = Readonly<Record<CharacterId, HomebrewEntry>>;

interface Sortable {
	id: CharacterId;
	type: CharacterType;
	ability: string;
	name: string;
}

function homebrewSortable(
	id: CharacterId,
	entry: HomebrewEntry,
	types: readonly CharacterType[]
): Sortable | undefined {
	// One of the game's types, as Werewolf's `villager`; an unknown team is left out.
	const type = types.find((t) => t === entry.team);
	if (!type) return undefined;
	const text = (value: unknown) => (typeof value === 'string' ? value : '');
	return { id, type, ability: text(entry.ability), name: text(entry.name) };
}

/**
 * The ids in TPI's Sort Order. Homebrew entries win over official characters with the same
 * id (as when a script overrides one); unknown ids and repeats are left out.
 */
export function scriptOrder(
	ids: Iterable<CharacterId>,
	data: GameData,
	homebrew: HomebrewEntries = {},
	/** The game's type order (`typeOrder`); Clocktower's when not given. */
	types: readonly CharacterType[] = CHARACTER_TYPES
): CharacterId[] {
	const characters = [...new Set(ids)].flatMap((id): Sortable[] => {
		const entry = Object.hasOwn(homebrew, id) ? homebrew[id] : undefined;
		const sortable = entry ? homebrewSortable(id, entry, types) : data.byId.get(id);
		return sortable ? [sortable] : [];
	});
	return sortByStandardOrder(characters, types).map((c) => c.id);
}

export interface BuiltScriptDetails {
	name: string;
	author: string;
	/** The script's version, such as "1.2"; left out of `_meta` when empty. */
	version?: string;
	/** What the script is about (`ScriptMeta.description`); left out of `_meta` when empty. */
	description?: string;
	/** The fonts chosen for it (`ScriptMeta.fonts`); left out of `_meta` when there are none. */
	fonts?: MadeFonts;
	/**
	 * The game the script plays (`ScriptMeta.ruleset`, Trevor 2026-12-18: the builder chooses
	 * the game it is built for); left out for Blood on the Clocktower, the game a script with
	 * none plays, and carried whole (`ScriptMeta.game`) when it is one of the Library's.
	 */
	game?: string;
	/** The rules the script brings, each left out of `_meta` when it has none. */
	rules?: Pick<ScriptMeta, 'bootlegger' | 'bootleggerRules' | 'specialRules'>;
}

/**
 * The script in TPI's format: `_meta` (name, and author and version when given), then the
 * characters.
 */
export function builtScriptJson(
	ids: Iterable<CharacterId>,
	details: BuiltScriptDetails,
	data: GameData,
	homebrew: HomebrewEntries = {}
): unknown[] {
	const meta: { id: '_meta' } & Partial<ScriptMeta> = { id: '_meta', name: details.name.trim() };
	const author = details.author.trim();
	if (author) meta.author = author;
	const version = details.version?.trim();
	if (version) meta.version = version;
	const description = details.description?.trim();
	if (description) meta.description = description;
	if (details.fonts && Object.keys(details.fonts).length) meta.fonts = details.fonts;
	// A game from the Library goes in whole, so the script plays where that game isn't. The one
	// that comes with the app is everywhere, so its name is enough.
	const library = details.game ? libraryGame(details.game) : undefined;
	if (library && !library.comesWithApp) meta.game = library.ruleset;
	else if (details.game) meta.ruleset = details.game;
	const lines = scriptRules(details.rules);
	if (lines.length) {
		meta.bootlegger = lines;
		// What the lines do means nothing without them.
		if (details.rules?.bootleggerRules) meta.bootleggerRules = details.rules.bootleggerRules;
	}
	if (details.rules?.specialRules?.length) meta.specialRules = details.rules.specialRules;
	return [
		meta,
		...scriptOrder(ids, data, homebrew, typeOrder(builderRuleset(details.game))).map((id) =>
			Object.hasOwn(homebrew, id) ? { ...homebrew[id], id } : id
		)
	];
}

/**
 * How many of each type a script for the game usually has, shown beside the builder's counts as
 * a guide, never a limit (Trevor, 2026-10-18): the game's `scripts` part, or the chosen game
 * mode's (Teensyville). Blood on the Clocktower's full script is 13, 4, 4, 4, as TPI's "Behind
 * the Curtain #6" gives; Teensyville's 6, 2, 2, 2 is from the BotC wiki's Teensyville page.
 */
export function usualScriptCounts(
	ruleset: Ruleset,
	mode?: GameMode
): Readonly<Record<string, number>> {
	return mode?.game?.scripts?.counts ?? ruleset.scripts.counts;
}

/** The most of one type a script's expected count can be set to. */
export const MAX_EXPECTED_COUNT = 40;

/**
 * What a script is measured against: the usual counts, with any type the builder set
 * itself in their place (Trevor, 2026-10-26: some scripts have 1 Demon, some 4, some 5 or 6
 * Outsiders or Minions). Still a guide, never a limit.
 */
export function expectedScriptCounts(
	usual: Readonly<Record<string, number>>,
	set: Readonly<Record<string, number>> = {}
): Record<string, number> {
	return Object.fromEntries(Object.entries(usual).map(([type, n]) => [type, set[type] ?? n]));
}

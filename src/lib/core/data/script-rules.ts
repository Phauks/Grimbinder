/**
 * A script's own rules and the Fabled and Loric it brings into a game.
 *
 * - Script rules are the Bootlegger lines in `_meta.bootlegger` (TPI's `script-schema.json`).
 *   The Bootlegger is the Loric that says a script has homebrew characters or rules
 *   (https://wiki.bloodontheclocktower.com/Bootlegger), so its ability shows the script's own
 *   lines in place of TPI's sentence. Every Script World Cup 2025 finalist carries its rule this
 *   way (https://botc-script-viewer.sthom.kiwi/wc25/), and some split one rule over two lines,
 *   so the lines are joined with a space. A script may also say what its lines do, as a rules
 *   block in `_meta.bootleggerRules` (M61f, an app extension): the Bootlegger in play carries it,
 *   so the engine acts on it the way it does on any Fabled or Loric (`rules/rule-sources.ts`).
 * - A game starts with the script's Fabled and Loric in play, plus the Bootlegger when the
 *   script has rules (Trevor, 2026-10-18) or homebrew characters (the wiki's Bootlegger). A `jinxesOnly` character (the Djinn) is left out: the
 *   app never mentions it, since jinxes show on their own (Trevor, 2026-10-17).
 */
import { rulesOf, rulesOfCharacter } from '#lib/core/data/rules/index.ts';
import { isCustomCharacter } from '#lib/core/data/character-type.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { typeRole } from '#lib/core/data/ruleset/ports.ts';
import type { Character, CharacterId, Script, ScriptMeta } from '#lib/core/data/types.ts';

/** Whether a character carries a script's own rules (its `carriesScriptRules`, the Bootlegger). */
export const carriesScriptRules = (character: Character): boolean =>
	rulesOfCharacter(character)?.carriesScriptRules === true;

/** The character that carries a script's own rules, from the game's lookup or a list. */
export function scriptRulesCarrier(
	characters: Iterable<Character> | ReadonlyMap<CharacterId, Character>
): Character | undefined {
	const all = characters instanceof Map ? characters.values() : characters;
	for (const c of all as Iterable<Character>) if (carriesScriptRules(c)) return c;
	return undefined;
}

/** The script's Bootlegger lines, trimmed, without empty ones. */
export function scriptRules(
	meta: Partial<Pick<ScriptMeta, 'name' | 'bootlegger'>> | undefined
): string[] {
	return (meta?.bootlegger ?? []).map((line) => line.trim()).filter((line) => line !== '');
}

/** The script's own lines, on or off, without the lines modes and rules `added` to them. */
export function ownScriptText(
	meta: ScriptMeta | undefined,
	added: readonly string[] = []
): { lines: string[]; on: boolean } {
	if (meta?.textOff) return { lines: scriptRules(meta.textOff), on: false };
	return { lines: scriptRules(meta).filter((line) => !added.includes(line)), on: true };
}

/**
 * The script with its own lines, and the block saying what they do, switched on or off for a
 * game (Trevor, 2026-12-22: a script's rules go on with it and each can be switched off). Off,
 * they wait in `textOff`; the lines modes and rules `added` stay either way.
 */
export function setScriptText(
	meta: ScriptMeta,
	on: boolean,
	added: readonly string[] = []
): ScriptMeta {
	const own = ownScriptText(meta, added);
	if (own.on === on || own.lines.length === 0) return meta;
	const { textOff, bootlegger = [], bootleggerRules, ...rest } = meta;
	if (on) {
		const lines = [...(textOff?.bootlegger ?? []), ...bootlegger];
		const block = textOff?.bootleggerRules;
		return { ...rest, bootlegger: lines, ...(block ? { bootleggerRules: block } : {}) };
	}
	const kept = bootlegger.filter((line) => added.includes(line));
	return {
		...rest,
		...(kept.length ? { bootlegger: kept } : {}),
		textOff: { bootlegger: own.lines, ...(bootleggerRules ? { bootleggerRules } : {}) }
	};
}

/**
 * The Bootlegger as this script has it: its ability is the script's rules, if any, and the
 * script's `bootleggerRules` block (M61f) is laid over its own rules, a part there in place of
 * the Bootlegger's part of that name (as a jinx patch is, `rules-for.ts`). So a script can
 * say what its lines do and the engine reads it like any rule source's block: a
 * `setupModifier` there replaces reading the lines' [brackets]. A script with no lines has none.
 */
export function bootleggerWithRules(
	bootlegger: Character,
	meta: ScriptMeta | undefined
): Character {
	const rules = scriptRules(meta);
	if (!rules.length) return bootlegger;
	const block = meta?.bootleggerRules;
	const own = rulesOfCharacter(bootlegger);
	return {
		...bootlegger,
		ability: rules.join(' '),
		...(block ? { rules: { ...own, ...block } } : {})
	};
}

/**
 * A script's character list as players read it: the Bootlegger shows the script's rules, and
 * is added at the end when the script has rules but doesn't list it. `bootlegger` is TPI's.
 */
export function withScriptRules(
	characters: readonly Character[],
	meta: ScriptMeta | undefined,
	bootlegger: Character | undefined
): Character[] {
	const rules = scriptRules(meta);
	if (!rules.length) return [...characters];
	const listed = characters.some(carriesScriptRules);
	const shown = characters.map((c) => (carriesScriptRules(c) ? bootleggerWithRules(c, meta) : c));
	return listed || !bootlegger ? shown : [...shown, bootleggerWithRules(bootlegger, meta)];
}

/**
 * The Fabled and Loric a new game starts with, in script order: those on the script, then
 * the Bootlegger if the script has rules or homebrew characters and doesn't list it. `characters` is the game's
 * lookup (official characters plus the script's homebrew ones).
 */
export function startingRuleCharacters(
	script: Script,
	characters: ReadonlyMap<CharacterId, Character>
): CharacterId[] {
	const ids: CharacterId[] = [];
	let homebrew = false;
	for (const entry of script.entries) {
		if (
			entry.kind === 'custom' &&
			isCustomCharacter(entry.character) &&
			!carriesScriptRules(entry.character)
		)
			homebrew = true;
		const character = entry.kind === 'official' ? characters.get(entry.id) : entry.character;
		if (!character || ids.includes(character.id)) continue;
		if (rulesOf(character.id, characters)?.jinxesOnly) continue;
		if (typeRole(rulesetOf(script), character.type) === 'rule') ids.push(character.id);
	}
	const bootlegged = homebrew || scriptRules(script.meta).length > 0;
	const carrier = scriptRulesCarrier(characters);
	// A game without that kind of character (a game of one's own) has nobody to say so.
	const fits = carrier && typeRole(rulesetOf(script), carrier.type) === 'rule';
	if (bootlegged && fits && !ids.includes(carrier.id)) ids.push(carrier.id);
	return ids;
}

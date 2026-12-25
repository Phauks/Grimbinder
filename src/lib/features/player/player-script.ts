/**
 * What players see of a script: characters grouped by type, the jinxes between them, and
 * the night order with TPI's night text (Trevor, 2026-10-15). Built from core's script, jinx and
 * night-order rules; nothing here is authored rules text.
 */
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { nightSheetOf } from '#lib/core/rules/night/game-sheet.ts';
import {
	type Character,
	type CharacterId,
	type CharacterType,
	type GameData,
	type LoadedScript
} from '#lib/core/data/index.ts';
import { MAX_DEALT_PLAYERS } from '#lib/core/rules/setup/distribution.ts';
import { gameTypeOrder, typeJoinsGame } from '#lib/features/reference/game-words.svelte.ts';
import { scriptJinxes, type ScriptJinx } from '#lib/core/rules/jinxes/jinxes.ts';
import { scriptRulesCarrier, withScriptRules } from '#lib/core/data/script-rules.ts';
import { rulesOfCharacter } from '#lib/core/data/rules-of.ts';
import {
	isNightMarker,
	nightOrder,
	noTeamInfo,
	type NightStep
} from '#lib/core/rules/night/night-order.ts';
import { type Night } from '#lib/core/model/overrides.ts';

export interface TypeGroup {
	type: CharacterType;
	characters: Character[];
}

/**
 * The script's characters by type, in the game's type order, script order within a type.
 * `groupOf` names the group a type is listed in (Ultimate Werewolf lists its Minion with the
 * Werewolves).
 */
export function groupByType(
	characters: readonly Character[],
	keep?: CharacterType,
	groupOf: (type: CharacterType) => CharacterType = (type) => type
): TypeGroup[] {
	return gameTypeOrder()
		.map((type) => ({
			type,
			characters: characters.filter((c) => groupOf(c.type) === type)
		}))
		.filter((g) => g.characters.length > 0 || g.type === keep);
}

/**
 * The characters on the player's script sheet: the script's own, plus, for an official
 * edition, its Travellers, which TPI recommends for that edition though they are not on its
 * character sheet (Trevor, 2026-10-16). A custom script's Travellers are the ones it lists.
 * The Bootlegger shows the script's own rules (core `script-rules.ts`).
 */
export function sheetCharacters(script: LoadedScript, data: GameData): Character[] {
	const own = withScriptRules(script.characters, script.meta, scriptRulesCarrier(data.characters));
	if (!script.edition) return own;
	const listed = new Set(script.characters.map((c) => c.id));
	const travellers = data.characters.filter(
		(c) => c.edition === script.edition && typeJoinsGame(c.type) && !listed.has(c.id)
	);
	return [...own, ...travellers];
}

/**
 * Whether a character's ability is only the jinxes (its `jinxesOnly` part, the Djinn). Its rule
 * is the Jinxes section, so the script sheet leaves it out unless asked (Trevor, 2026-11-16), as
 * the Script Tool's printout does (https://wiki.bloodontheclocktower.com/Djinn).
 */
export const isJinxesOnly = (character: Character): boolean =>
	rulesOfCharacter(character)?.jinxesOnly === true;

/** `characters` without the jinxes-only ones, unless `show`. */
export function sheetRuleCharacters<C extends Character>(
	characters: readonly C[],
	show: boolean
): readonly C[] {
	return show ? characters : characters.filter((c) => !isJinxesOnly(c));
}

/** The name of the official jinxes-only character, for the switch that shows it. */
export function jinxesOnlyName(data: GameData): string | undefined {
	return data.characters.find(isJinxesOnly)?.name;
}

/**
 * The characters a game's script sheet lists, for both the Script and Night tabs: in a game
 * (`inPlay` or `travellers` given), the script's characters with only the Travellers in play,
 * each one whether the script recommends it or not (Trevor, 2026-11-02: a Voudon added though
 * not recommended showed under Recommended Travellers; 2026-11-12: Travellers not in play showed
 * in the Night tab). Outside a game, `listed` as it is.
 */
export function gameSheetCharacters(
	listed: readonly Character[],
	byId: ReadonlyMap<CharacterId, Character>,
	inPlay?: readonly CharacterId[],
	travellers?: readonly { characterId: CharacterId }[]
): readonly Character[] {
	if (inPlay === undefined && travellers === undefined) return listed;
	const ids = [...(travellers ?? []).map((p) => p.characterId), ...(inPlay ?? [])];
	const playing = ids
		.filter((id, i) => ids.indexOf(id) === i)
		.flatMap((id) => {
			const c = listed.find((l) => l.id === id) ?? byId.get(id);
			return typeJoinsGame(c?.type) && c ? [c] : [];
		});
	return [...listed.filter((c) => !typeJoinsGame(c.type)), ...playing];
}

export function playerJinxes(script: LoadedScript, data: GameData): ScriptJinx[] {
	return scriptJinxes(
		data.jinxes,
		script.characters.map((c) => c.id),
		script.homebrewJinxes,
		new Map(script.characters.map((c) => [c.id, c]))
	);
}

export type PlayerNightEntry =
	| {
			kind: 'marker';
			/** Dusk, Dawn, a team info step (`minioninfo`, or a game's own `werewolfinfo`). */
			id: string;
			/** A game's own team info step: its name, what to do and the team it wakes. */
			title?: string;
			text?: string;
			team?: string;
			out?: string;
	  }
	| {
			kind: 'character';
			character: Character;
			/** TPI's night text for this step (the character's night reminder). */
			text?: string;
			/** Drawn faint with this beside its name: why it has no part in the night. */
			out?: string;
	  };

export interface PlayerNight {
	night: Night;
	entries: PlayerNightEntry[];
}

/**
 * The night order for players: every character on the script that wakes this night, in
 * order, with Dusk, the game's team info steps (Minion info and Demon info) and Dawn. Uses the script's own `_meta` order
 * when it has one. In a game, `characters` are the ones its Script tab lists
 * (`gameSheetCharacters`), so a Traveller not in play has no step.
 */
export function playerNight(
	script: LoadedScript,
	data: GameData,
	night: Night,
	characters: readonly Character[] = script.characters
): PlayerNight {
	const order = nightOrder({
		night,
		sheet: nightSheetOf(rulesetOf(script), data),
		official: data.byId,
		inPlay: characters,
		// Always lay out Minion and Demon info: the player view doesn't know the player count.
		players: MAX_DEALT_PLAYERS,
		customOrder: night === 'first' ? script.meta.firstNight : script.meta.otherNight,
		...noTeamInfo({ meta: script.meta })
	});
	const entries: PlayerNightEntry[] = [];
	// Dawn is always last (Trevor, 2026-11-04), so TPI's after-Dawn announcements (the
	// Leviathan, the Vizier) come just before it, as on the Storyteller's board.
	const steps = [
		...order.steps.filter((s) => !s.afterDawn && s.id !== 'dawn'),
		...order.steps.filter((s) => s.afterDawn),
		...order.steps.filter((s) => s.id === 'dawn')
	];
	for (const step of steps) {
		if (step.kind === 'marker' && step.team !== undefined) entries.push(teamInfoEntry(step));
		else if (step.kind === 'marker' && isNightMarker(step.id))
			entries.push({ kind: 'marker', id: step.id });
		else if (step.kind === 'character' && step.character)
			entries.push({ kind: 'character', character: step.character, text: step.reminder });
	}
	return { night, entries };
}

/** A team info step in the game's words (`team-info.ts`), as a player's night order lists it. */
export function teamInfoEntry(step: NightStep): PlayerNightEntry {
	return {
		kind: 'marker',
		id: step.id,
		...(step.title !== undefined ? { title: step.title } : {}),
		...(step.reminder !== undefined ? { text: step.reminder } : {}),
		...(step.team !== undefined ? { team: step.team } : {})
	};
}

/**
 * The version of a script: its site's version when it came from BotC Scripts or a connector, else the
 * one in its own `_meta` (the Script builder writes it, Trevor 2026-10-18).
 */
export function scriptVersion(
	saved: { source: { kind: string; version?: string } } | undefined,
	meta?: { version?: string }
) {
	const kind = saved?.source.kind;
	const fromSource =
		kind === 'botcscripts' || kind === 'connector' ? saved?.source.version : undefined;
	return fromSource || meta?.version?.trim() || undefined;
}

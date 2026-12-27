/**
 * Script loader: official editions by id or name, and script JSON pasted or uploaded in
 * any shape TPI's `script-schema.json` allows, plus the odd shapes found in the wild.
 *
 * Unlike `parseScript` (strict, throws), this loader never gives up on a whole script
 * because of one bad entry: it loads what it can and returns a list of problems in plain
 * language. Pocket Grimoire's recurring breakages were all homebrew scripts with unusual
 * shapes (03-issues-and-requests.md: PG 190 and PG 195 custom JSON refused, PG 127 underscores in
 * custom ids, PG 111 and PG 153 Cyrillic and umlauts), so every one of those has a fixture test.
 *
 * Format reference: https://wiki.bloodontheclocktower.com/Script_Tool links to the tool;
 * the JSON format itself is TPI's `script-schema.json` (botc-release).
 */
import { scriptLanguages } from '#lib/core/workshop/languages/shown-words.ts';
import type { ItemLanguages } from '#lib/core/workshop/languages/item-languages.ts';
import { asScriptList } from './bloodstar-save.ts';
import type { GameData } from './game-data.ts';
import { parseImageColour } from './image-colour.ts';
import { findJinx } from './jinxes.ts';
import { withSpecialParts } from './tpi-special-hooks.ts';
import { normaliseCharacterId, parseCharacter, parseSpecial } from './parse.ts';
import {
	NIGHT_MARKERS,
	TEXT_META_KEYS,
	type Character,
	type CharacterId,
	type CharacterType,
	type Jinx,
	type Script,
	type ScriptMeta,
	type Special
} from './types.ts';
import { describe, Issues, isObject, type Json } from './validate.ts';
import { loadMadeWith } from './script-bootlegger.ts';
import { readScriptGame, rulesetOf } from './ruleset/index.ts';
import { missingGame } from './ruleset/moved-games.ts';
import { normaliseTeam, scriptTypes } from './script-types.ts';
import { markOwnCharacters } from './own-characters.ts';
import { withNamedCharacters } from './script-ids.ts';
import { suggest } from './script-suggest.ts';
import { checkScriptJinxRules, withReadableRules, type PendingJinx } from './script-jinx-rules.ts';

export type ScriptProblemSeverity = 'error' | 'warning' | 'info';

/**
 * Something the loader could not use (`error`: that part was skipped), changed to make it
 * usable (`warning`), or just wants to mention (`info`). Messages are written for the
 * Storyteller, not for developers.
 */
export interface ScriptProblem {
	severity: ScriptProblemSeverity;
	/** Where in the script: "Entry 4 (fortune_teler)", "Script details", "JSON". */
	where: string;
	message: string;
}

/** A script ready to play: official characters resolved, homebrew characters validated. */
export interface LoadedScript {
	/**
	 * Display name: `_meta.name`, or the edition name; empty when the script has none (no
	 * invented name, Trevor 2026-10-16: UIs show "None").
	 */
	name: string;
	meta: ScriptMeta;
	/** Set when this is an official edition loaded by id (`tb`, `bmr`, `snv`). */
	edition?: string;
	/** Every character on the script, in script order, without duplicates. */
	characters: Character[];
	/** Ids of characters defined by the script itself (homebrew, or official ids overridden). */
	homebrew: CharacterId[];
	/**
	 * The script's own jinxes (`jinxes` on a script entry, a custom character's or an official
	 * one's), each with its `rules` when it has any the app can use (`script-jinx-rules.ts`).
	 */
	homebrewJinxes: Jinx[];
	/** Ids the loader rewrote, original → id used ("fortune_teller" → "fortuneteller"). */
	renamedIds: Record<string, CharacterId>;
	/** Its words in other languages, kept beside its file and never in it (`scriptToJson`). */
	languages?: ItemLanguages;
}

export interface ScriptLoadResult {
	/** Undefined only when nothing usable was found (not JSON, no characters at all). */
	script?: LoadedScript;
	problems: ScriptProblem[];
	/** True when there are no `error` problems. Warnings and info do not count. */
	ok: boolean;
	/** The script as read, when no game on this device has any of the characters it names. */
	unknown?: readonly unknown[];
}

/** The official editions that are playable scripts on their own. */
export const OFFICIAL_EDITIONS = [
	{ id: 'tb', name: 'Trouble Brewing' },
	{ id: 'bmr', name: 'Bad Moon Rising' },
	{ id: 'snv', name: 'Sects & Violets' }
] as const;
export type OfficialEditionId = (typeof OFFICIAL_EDITIONS)[number]['id'];

const PLAYABLE_TYPES: readonly CharacterType[] = ['townsfolk', 'outsider', 'minion', 'demon'];

/** Finds an official edition by id or name, forgiving case, spacing and "&" vs "and". */
export function findEdition(query: string): (typeof OFFICIAL_EDITIONS)[number] | undefined {
	const key = normaliseCharacterId(query.replace(/&/g, 'and'));
	return OFFICIAL_EDITIONS.find(
		(e) => e.id === key || normaliseCharacterId(e.name.replace(/&/g, 'and')) === key
	);
}

/**
 * An official edition as a script: its Townsfolk, Outsiders, Minions and Demons in TPI's
 * order (the edition's Travellers are not on the script sheet; they can join any game).
 * https://wiki.bloodontheclocktower.com/Trouble_Brewing (and the BMR / S&V pages)
 */
export function editionScript(edition: string, data: GameData): LoadedScript | undefined {
	const found = findEdition(edition);
	if (!found) return undefined;
	return {
		name: found.name,
		meta: { name: found.name, author: 'The Pandemonium Institute' },
		edition: found.id,
		characters: data.characters.filter(
			(c) => c.edition === found.id && PLAYABLE_TYPES.includes(c.type)
		),
		homebrew: [],
		homebrewJinxes: [],
		renamedIds: {}
	};
}

const MARKERS: readonly string[] = NIGHT_MARKERS;

/** Where a JSON.parse error happened, as "line 3, column 5". */
function jsonErrorPosition(text: string, error: unknown): string | undefined {
	const message = error instanceof Error ? error.message : String(error);
	const lineCol = /line (\d+) column (\d+)/.exec(message);
	if (lineCol) return `line ${lineCol[1]}, column ${lineCol[2]}`;
	const pos = /position (\d+)/.exec(message);
	if (!pos) return undefined;
	const before = text.slice(0, Number(pos[1]));
	const line = before.split('\n').length;
	const column = before.length - before.lastIndexOf('\n');
	return `line ${line}, column ${column}`;
}

/**
 * Loads a script from text: an edition id or name ("tb", "Bad Moon Rising"), or script JSON
 * as pasted or read from a file. Handles a byte-order mark, “smart quotes” from messaging
 * apps and trailing commas, each with a warning.
 */
export function loadScriptText(text: string, data: GameData): ScriptLoadResult {
	const trimmed = text.replace(/^\uFEFF/, '').trim();
	if (trimmed === '') {
		return failed('Script', 'The script is empty. Paste the script JSON or choose a file.');
	}
	const edition = findEdition(trimmed);
	if (edition && !/^[[{]/.test(trimmed)) {
		return { script: editionScript(edition.id, data), problems: [], ok: true };
	}
	if (/^https?:\/\//i.test(trimmed)) {
		return failed('Script', 'This is a link, not script JSON. Use “Load from a link” instead.');
	}
	const fixes: ScriptProblem[] = [];
	let json: unknown;
	try {
		json = JSON.parse(trimmed);
	} catch (error) {
		// Retry with the two repairs that cover most hand-edited scripts.
		let repaired = trimmed;
		if (/[“”]/.test(repaired)) {
			repaired = repaired.replace(/[“”]/g, '"');
			fixes.push(
				warn(
					'JSON',
					'Curly quotes (“ ”) were replaced with straight quotes. A messaging app may have changed them.'
				)
			);
		}
		if (/,\s*[\]}]/.test(repaired)) {
			repaired = repaired.replace(/,(\s*[\]}])/g, '$1');
			fixes.push(warn('JSON', 'Commas before a closing ] or } were removed.'));
		}
		try {
			if (fixes.length === 0) throw error;
			json = JSON.parse(repaired);
		} catch (second) {
			const at = jsonErrorPosition(repaired, second);
			return failed(
				'JSON',
				`This is not valid script JSON${at ? ` (problem near ${at})` : ''}. Check that it was copied in full.`
			);
		}
	}
	const result = loadScript(json, data);
	return { ...result, problems: [...fixes, ...result.problems] };
}

function problem(severity: ScriptProblemSeverity, where: string, message: string): ScriptProblem {
	return { severity, where, message };
}
const error = (where: string, message: string) => problem('error', where, message);
const warn = (where: string, message: string) => problem('warning', where, message);
const info = (where: string, message: string) => problem('info', where, message);

function failed(where: string, message: string): ScriptLoadResult {
	return { problems: [error(where, message)], ok: false };
}

function label(index: number, id?: unknown): string {
	return typeof id === 'string' && id !== '' ? `Entry ${index + 1} (${id})` : `Entry ${index + 1}`;
}

/** Finds the character list in a top-level object some tools export instead of an array. */
function unwrapObject(json: Json): { list?: unknown[]; meta?: Json } {
	for (const key of ['characters', 'roles', 'script', 'data']) {
		if (Array.isArray(json[key])) {
			const meta = isObject(json._meta)
				? json._meta
				: typeof json.name === 'string'
					? json
					: isObject(json.meta)
						? json.meta
						: undefined;
			return { list: json[key] as unknown[], meta };
		}
	}
	return {};
}

/**
 * Loads a parsed script value. Accepts everything `script-schema.json` allows (string ids,
 * `{ id }` objects, full homebrew characters, `_meta` anywhere in the list) and repairs or
 * skips the rest, reporting each problem.
 */
export function loadScript(input: unknown, data: GameData): ScriptLoadResult {
	const { json, problems } = asScriptList(input);
	let list: unknown[];
	let metaRaw: Json | undefined;
	if (Array.isArray(json)) list = json;
	else if (isObject(json)) {
		const unwrapped = unwrapObject(json);
		if (!unwrapped.list) {
			if (json.id === '_meta') {
				return failed('Script', 'This only has the script details (_meta), no characters.');
			}
			return failed(
				'Script',
				'A script is a list of characters in [ ], but this is a single { } object.'
			);
		}
		list = unwrapped.list;
		metaRaw = unwrapped.meta;
		problems.push(
			info('Script', 'The character list was inside an object; it was read from there.')
		);
	} else {
		return failed('Script', `A script is a list of characters, but this is a ${describe(json)}.`);
	}

	const given = metaRaw ? [...list, { ...metaRaw, id: '_meta' }] : list;
	const written = withNamedCharacters(given, (id) => data.byId.has(id));
	if (written !== given) [list, metaRaw] = [[...written], undefined];

	const characters: Character[] = [];
	const homebrew: CharacterId[] = [];
	const pendingJinxes: PendingJinx[] = [];
	const renamedIds: Record<string, CharacterId> = {};
	const seen = new Map<CharacterId, string>();
	let customCount = 0;
	/** Each script-carried character's entry as written, to tell a game's own from custom. */
	const raws = new Map<Character, Json>();
	/** Characters only named, that nothing here has: where, and as the script writes them. */
	const unknown: { where: string; id: string }[] = [];
	let named = 0;

	const add = (character: Character, where: string, isHomebrew: boolean) => {
		const first = seen.get(character.id);
		if (first !== undefined) {
			problems.push(warn(where, `${character.name} is already on the script (${first}); skipped.`));
			return;
		}
		seen.set(character.id, where);
		characters.push(character);
		if (isHomebrew) homebrew.push(character.id);
	};

	const official = (rawId: string, where: string): Character | undefined => {
		named++;
		const id = normaliseCharacterId(rawId);
		const character = data.byId.get(id);
		if (character) {
			if (id !== rawId) renamedIds[rawId] = id;
			return character;
		}
		unknown.push({ where, id: rawId });
		return undefined;
	};
	/** Whether no game here has any of the characters it names. */
	const noneHere = () => written === given && unknown.length > 0 && unknown.length === named;
	/** What is wrong with the unknown ones: once for all of them, when that is every one. */
	const unknownProblems = (): ScriptProblem[] => {
		const ids = unknown.map((u) => u.id);
		if (named > 1 && noneHere())
			return [error('Script', `No game on this device has these characters: ${ids.join(', ')}.`)];
		return unknown.map(({ where, id }) => {
			const plain = normaliseCharacterId(id);
			const near = plain ? suggest(plain, [...data.characters, ...characters]) : undefined;
			const meant = near ? ` Did you mean ${near.name} (${near.id})?` : '';
			return error(where, `“${id}” isn’t in any game on this device.${meant} Skipped.`);
		});
	};

	const details =
		metaRaw ??
		list.find(
			(raw): raw is Json =>
				isObject(raw) && typeof raw.id === 'string' && normaliseCharacterId(raw.id) === 'meta'
		);
	const missing = missingGame(details);
	if (missing) {
		const message = `This script plays ${missing}. Add ${missing} to your Library from the Workshop, then try again.`;
		return { problems: [error('Script', message)], ok: false };
	}
	const types = scriptTypes(details);

	list.forEach((raw, index) => {
		if (typeof raw === 'string') {
			const where = label(index, raw);
			if (raw === '_meta') {
				problems.push(warn(where, 'A bare "_meta" string has no script details; ignored.'));
				return;
			}
			const character = official(raw, where);
			if (character) add(character, where, false);
			return;
		}
		if (!isObject(raw)) {
			problems.push(
				error(
					label(index),
					`Expected a character id or a character object, but found ${describe(raw)}. Skipped.`
				)
			);
			return;
		}
		const where = label(index, raw.id ?? raw.name);
		if (typeof raw.id === 'string' && normaliseCharacterId(raw.id) === 'meta') {
			if (metaRaw)
				problems.push(warn(where, 'The script has more than one _meta; used the first.'));
			else metaRaw = raw;
			return;
		}
		const isFull = raw.team !== undefined || raw.ability !== undefined;
		if (!isFull) {
			// `{ id }` (deprecated in the schema) or a stub with just id/name/image.
			const ref =
				typeof raw.id === 'string' ? raw.id : typeof raw.name === 'string' ? raw.name : '';
			if (!ref) {
				problems.push(error(where, 'This entry has no id. Skipped.'));
				return;
			}
			const character = official(ref, where);
			if (!character) return;
			add(character, where, false);
			// An official character's entry may hold the script's own jinxes for it.
			pendingJinxes.push(...readHomebrewJinxes(raw, character.id, where, problems));
			return;
		}
		const character = loadHomebrew(raw, index, where, problems, types, () => ++customCount);
		if (!character) return;
		// The official character written out word for word loads as the official one (M58).
		const same = data.byId.get(character.id);
		if (same && raw.rules === undefined && sameText(character, same)) {
			add(same, where, false);
			pendingJinxes.push(...readHomebrewJinxes(raw, same.id, where, problems));
			return;
		}
		if (typeof raw.id === 'string' && raw.id !== character.id) renamedIds[raw.id] = character.id;
		if (data.byId.has(character.id)) {
			problems.push(
				info(where, `Uses the script's own version of ${character.name}, not the official one.`)
			);
		}
		add(character, where, true);
		raws.set(character, raw);
		pendingJinxes.push(...readHomebrewJinxes(raw, character.id, where, problems));
	});
	problems.push(...unknownProblems());
	const missed = noneHere() ? { unknown: given } : {};
	const homebrewJinxes = checkScriptJinxRules(
		pendingJinxes,
		characters,
		homebrew,
		seen,
		(a, b) => findJinx(data.jinxes, a, b)?.reason,
		(where, message) => problems.push(warn(where, message))
	);

	const meta = loadMeta(metaRaw, seen, problems);
	markOwnCharacters(raws, meta, {
		written: homebrewJson,
		load: (json) => loadScript(json, data).script?.characters ?? []
	});

	if (characters.length === 0) {
		if (!unknown.length)
			problems.push(error('Script', 'No characters could be loaded from this script.'));
		return { problems, ok: false, ...missed };
	}
	// A Demon is needed only in a game that has one (Clocktower's or a game naming the type).
	const hasDemonType = rulesetOf({ meta }).types.some((t) => t.id === 'demon');
	if (hasDemonType && !characters.some((c) => c.type === 'demon')) {
		problems.push(warn('Script', 'The script has no Demon.'));
	}
	// Another game's own characters are not Blood on the Clocktower homebrew.
	if (!meta.ruleset && homebrew.some((id) => !data.byId.has(id)) && !seen.has('bootlegger')) {
		problems.push(
			info(
				'Script',
				'The script has homebrew characters, so the Bootlegger applies. https://wiki.bloodontheclocktower.com/Bootlegger'
			)
		);
	}

	const script: LoadedScript = {
		name: meta.name ?? '',
		meta,
		characters,
		homebrew,
		homebrewJinxes,
		renamedIds
	};
	return { script, problems, ok: !problems.some((p) => p.severity === 'error'), ...missed };
}

/** Text fields that should be strings, with the repair for numbers and the like. */
const sameText = (a: Character, b: Character) => a.name === b.name && a.ability === b.ability;

function coerceString(value: unknown): string | undefined {
	if (typeof value === 'string') return value;
	if (typeof value === 'number' || typeof value === 'boolean') return String(value);
	return undefined;
}

/**
 * Repairs a homebrew character into TPI's shape, then validates it with the same parser as
 * TPI's own data. Only a missing or unknown team, or an id that cannot be made usable,
 * makes the entry unusable; everything else is repaired or dropped with a warning.
 */
function loadHomebrew(
	raw: Json,
	index: number,
	where: string,
	problems: ScriptProblem[],
	types: ReadonlyMap<string, CharacterType>,
	nextCustom: () => number
): Character | undefined {
	const fixed: Json = { ...raw };
	const name = coerceString(raw.name)?.trim();

	// Id: TPI ids are lower-case letters and digits; scripts in the wild use underscores,
	// capitals, accents (PG 127, PG 153) or other alphabets (PG 111).
	const rawId = coerceString(raw.id) ?? name ?? '';
	let id = normaliseCharacterId(rawId);
	if (!id) {
		id = `homebrew${nextCustom()}`;
		problems.push(
			warn(
				where,
				rawId
					? `The id “${rawId}” has no Latin letters or digits, so it was given the id “${id}”.`
					: `This character has no id, so it was given the id “${id}”.`
			)
		);
	} else if (id !== rawId) {
		problems.push(info(where, `The id “${rawId}” was read as “${id}”.`));
	}
	fixed.id = id;

	if (!name) {
		fixed.name = id;
		problems.push(warn(where, `This character has no name; showing its id “${id}” instead.`));
	} else fixed.name = name;

	const team = normaliseTeam(raw.team, types);
	if (!team) {
		problems.push(
			error(
				where,
				raw.team === undefined
					? `${fixed.name} has no character type (team). Skipped.`
					: `${fixed.name} has an unknown character type “${String(raw.team)}” (expected one of: ${[...new Set(types.values())].join(', ')}). Skipped.`
			)
		);
		return undefined;
	}
	if (raw.team !== team)
		problems.push(info(where, `Character type “${String(raw.team)}” read as “${team}”.`));
	fixed.team = team;

	const ability = coerceString(raw.ability);
	if (ability === undefined) {
		problems.push(warn(where, `${fixed.name} has no ability text.`));
		fixed.ability = '';
	} else fixed.ability = ability;

	// A script's own character is never in an official edition. Scripts in the wild name their
	// homebrew set here ("edition": "elvencourt"), but the app reads `edition` as "an official
	// character whose icons ship with the app", so keeping it would ask for icons that don't
	// exist instead of the character's own images.
	delete fixed.edition;
	for (const key of ['flavor', 'firstNightReminder', 'otherNightReminder'] as const) {
		if (raw[key] === undefined || raw[key] === null) {
			delete fixed[key];
			continue;
		}
		const value = coerceString(raw[key]);
		if (value === undefined) {
			problems.push(warn(where, `Ignored ${key}: expected text, found ${describe(raw[key])}.`));
			delete fixed[key];
		} else fixed[key] = value;
	}

	for (const key of ['firstNight', 'otherNight'] as const) {
		const value = raw[key];
		if (value === undefined || value === null) {
			delete fixed[key];
			continue;
		}
		const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
		if (typeof n !== 'number' || !Number.isFinite(n)) {
			problems.push(
				warn(where, `Ignored ${key}: expected a number, found ${JSON.stringify(value)}.`)
			);
			delete fixed[key];
		} else if (n <= 0) {
			// The schema: 0 means the character does not wake that night.
			delete fixed[key];
		} else fixed[key] = n;
	}

	for (const key of ['reminders', 'remindersGlobal'] as const) {
		const value = raw[key];
		if (value === undefined || value === null) {
			delete fixed[key];
		} else if (typeof value === 'string') {
			fixed[key] = value === '' ? [] : [value];
		} else if (Array.isArray(value)) {
			const strings = value.filter((v): v is string => typeof v === 'string');
			if (strings.length !== value.length) {
				problems.push(
					warn(where, `Ignored ${value.length - strings.length} ${key} that were not text.`)
				);
			}
			fixed[key] = strings;
		} else {
			problems.push(warn(where, `Ignored ${key}: expected a list, found ${describe(value)}.`));
			delete fixed[key];
		}
	}

	if (raw.setup === 'true' || raw.setup === 'false') fixed.setup = raw.setup === 'true';
	else if (raw.setup !== undefined && typeof raw.setup !== 'boolean') {
		problems.push(warn(where, `Ignored setup: expected true or false.`));
		delete fixed.setup;
	}
	// Bracketed setup text marks a setup character even if the flag was left out.
	if (fixed.setup === undefined && /\[[^\]]+\]/.test(String(fixed.ability))) fixed.setup = true;

	if (raw.image !== undefined) {
		const images =
			typeof raw.image === 'string' ? [raw.image] : Array.isArray(raw.image) ? raw.image : [];
		const valid = images.filter((v): v is string => typeof v === 'string' && v.trim() !== '');
		if (valid.length !== images.length || images.length === 0) {
			problems.push(warn(where, 'Ignored an icon (image) that was not a link.'));
		}
		if (valid.length === 0) delete fixed.image;
		else fixed.image = typeof raw.image === 'string' ? valid[0] : valid;
	}
	if (raw.imageColour !== undefined) {
		const issues = new Issues();
		if (!parseImageColour(raw.imageColour, 'imageColour', issues)) {
			problems.push(warn(where, `Ignored its icon’s colour: ${issues.list.join('; ')}.`));
			delete fixed.imageColour;
		}
	}

	if (raw.special !== undefined) {
		const specials: Special[] = [];
		const items = Array.isArray(raw.special) ? raw.special : [raw.special];
		let dropped = 0;
		items.forEach((item, i) => {
			const issues = new Issues();
			const parsed = parseSpecial(item, `special[${i}]`, issues);
			if (parsed && issues.list.length === 0) specials.push(parsed);
			else dropped++;
		});
		if (dropped > 0) {
			problems.push(
				warn(
					where,
					`Ignored ${dropped} app feature${dropped === 1 ? '' : 's'} (special) this app does not know.`
				)
			);
		}
		fixed.special = specials.map((s) => ({ ...s }));
	}

	if (raw.rules !== undefined) {
		const reminders = [fixed.reminders, fixed.remindersGlobal];
		fixed.rules = withReadableRules(raw.rules, reminders, where, (at, message) =>
			problems.push(warn(at, message))
		);
	}

	const issues = new Issues();
	const character = parseCharacter(fixed, `[${index}]`, issues, {
		strict: false,
		scriptFields: true,
		types: [...new Set(types.values())]
	});
	if (!character) {
		// Should not happen after the repairs above; report rather than crash.
		problems.push(
			error(where, `Could not read this character: ${issues.list.join('; ')}. Skipped.`)
		);
		return undefined;
	}
	if (character.ability.length > 250 || character.name.length > 30)
		problems.push(
			info(where, `${character.name}: name or ability is longer than TPI's tools allow.`)
		);
	return withSpecialParts(character);
}

function readHomebrewJinxes(
	raw: Json,
	id: CharacterId,
	where: string,
	problems: ScriptProblem[]
): PendingJinx[] {
	if (raw.jinxes === undefined) return [];
	if (!Array.isArray(raw.jinxes)) {
		problems.push(warn(where, 'Ignored jinxes: expected a list.'));
		return [];
	}
	const out: PendingJinx[] = [];
	for (const item of raw.jinxes) {
		const other = isObject(item) ? coerceString(item.id) : undefined;
		const reason = isObject(item) ? coerceString(item.reason) : undefined;
		const otherId = other ? normaliseCharacterId(other) : '';
		if (!otherId || reason === undefined) {
			problems.push(warn(where, 'Ignored a jinx without both an id and a reason.'));
			continue;
		}
		const jinx: Jinx = { characters: [id, otherId], reason };
		out.push({
			jinx,
			where,
			...(isObject(item) && item.rules !== undefined ? { rules: item.rules } : {})
		});
	}
	return out;
}

function loadMeta(
	raw: Json | undefined,
	onScript: ReadonlyMap<CharacterId, string>,
	problems: ScriptProblem[]
): ScriptMeta {
	const where = 'Script details';
	if (!raw) return { name: '' };
	const meta: ScriptMeta = { name: coerceString(raw.name)?.trim() ?? '' };
	for (const key of TEXT_META_KEYS) {
		if (raw[key] === undefined || raw[key] === null) continue;
		const value = coerceString(raw[key]);
		if (value === undefined) problems.push(warn(where, `Ignored ${key}: expected text.`));
		else meta[key] = value;
	}
	if (typeof raw.hideTitle === 'boolean') meta.hideTitle = raw.hideTitle;
	const note = (message: string) => problems.push(warn(where, message));
	Object.assign(meta, readScriptGame(raw, note));
	loadMadeWith(raw, meta, note);
	for (const key of ['firstNight', 'otherNight'] as const) {
		if (raw[key] === undefined) continue;
		if (!Array.isArray(raw[key])) {
			problems.push(warn(where, `Ignored the custom ${nightName(key)} order: expected a list.`));
			continue;
		}
		const order: string[] = [];
		const unknown: string[] = [];
		for (const entry of raw[key] as unknown[]) {
			const id = typeof entry === 'string' ? normaliseCharacterId(entry) : '';
			if (MARKERS.includes(id) || onScript.has(id)) {
				if (!order.includes(id)) order.push(id);
			} else unknown.push(typeof entry === 'string' ? entry : describe(entry));
		}
		if (unknown.length > 0) {
			problems.push(
				warn(
					where,
					`The custom ${nightName(key)} order lists ${unknown.join(', ')}, which ${unknown.length === 1 ? 'is' : 'are'} not on the script; ignored.`
				)
			);
		}
		meta[key] = order;
	}
	return meta;
}

/** A script's own character in TPI's format: its character object, without jinxes. */
export function homebrewJson(character: Character): Json {
	const { type, special, ...rest } = character;
	const out: Json = { ...rest, team: type };
	// `game` is worked out on loading (a game's own character), never written out.
	delete out.game;
	if (special.length > 0) out.special = special;
	return out;
}

/** A loaded script in TPI's format (sharing, saving): `_meta`, official ids, homebrew objects. */
export function scriptToJson(script: LoadedScript): unknown[] {
	const meta: Json = { id: '_meta', ...script.meta, name: script.meta.name || script.name };
	// A game's own choice, not the script's: a copy is the script as the game plays it.
	delete meta.textOff;
	const homebrew = new Set(script.homebrew);
	const jinxes = new Map<CharacterId, Json[]>();
	for (const {
		characters: [a, b],
		reason,
		rules
	} of script.homebrewJinxes) {
		jinxes.set(a, [...(jinxes.get(a) ?? []), { id: b, reason, ...(rules ? { rules } : {}) }]);
	}
	return [
		meta,
		...script.characters.map((c) => {
			if (!homebrew.has(c.id))
				return jinxes.has(c.id) ? { id: c.id, jinxes: jinxes.get(c.id) } : c.id;
			const out: Json = homebrewJson(c);
			if (jinxes.has(c.id)) out.jinxes = jinxes.get(c.id);
			return out;
		})
	];
}

function nightName(key: 'firstNight' | 'otherNight'): string {
	return key === 'firstNight' ? 'first night' : 'other nights';
}

/**
 * The engine's `Script` for a loaded script (08-script-loading.md §5.2): official
 * characters by id, homebrew characters (and official ids the script overrides) with their
 * full data, plus homebrew jinxes. The script's display name is kept in `meta.name`.
 */
export function toScript(loaded: LoadedScript): Script {
	const homebrew = new Set(loaded.homebrew);
	const script: Script = {
		meta: { ...loaded.meta, name: loaded.meta.name || loaded.name },
		entries: loaded.characters.map((character) =>
			homebrew.has(character.id)
				? { kind: 'custom', character }
				: { kind: 'official', id: character.id }
		)
	};
	if (loaded.homebrewJinxes.length > 0) script.jinxes = [...loaded.homebrewJinxes];
	const languages = scriptLanguages(loaded.languages, loaded.homebrew);
	if (languages) script.languages = languages;
	return script;
}

/** The official edition a game's script is: its name is the edition's, with no homebrew. */
export function scriptEdition(script: Script): (typeof OFFICIAL_EDITIONS)[number] | undefined {
	if (script.entries.some((entry) => entry.kind === 'custom')) return undefined;
	const name = script.meta?.name ?? '';
	return OFFICIAL_EDITIONS.find((e) => e.name === name);
}

/**
 * The reverse of `toScript`, for a saved game's script: official ids are resolved against
 * `data`. Ids `data` no longer knows (a newer build removed them) are left out and returned
 * in `missing`, so the caller can tell the Storyteller instead of failing.
 */
export function fromScript(
	script: Script,
	data: GameData
): { script: LoadedScript; missing: CharacterId[] } {
	const characters: Character[] = [];
	const homebrew: CharacterId[] = [];
	const missing: CharacterId[] = [];
	for (const entry of script.entries) {
		if (entry.kind === 'custom') {
			// Games saved before homebrew dropped `edition` (see loadHomebrew) still carry it.
			const character = { ...entry.character };
			delete character.edition;
			characters.push(character);
			homebrew.push(entry.character.id);
			continue;
		}
		const character = data.byId.get(entry.id);
		if (character) characters.push(character);
		else missing.push(entry.id);
	}
	const meta: ScriptMeta = { ...script.meta, name: script.meta?.name ?? '' };
	const edition = scriptEdition(script);
	return {
		script: {
			name: meta.name || edition?.name || '',
			meta,
			...(edition ? { edition: edition.id } : {}),
			characters,
			homebrew,
			homebrewJinxes: [...(script.jinxes ?? [])],
			renamedIds: {},
			...(script.languages ? { languages: script.languages } : {})
		},
		missing
	};
}

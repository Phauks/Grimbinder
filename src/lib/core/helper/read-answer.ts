/**
 * Reads what the Helper's model answered. A draft goes on only as the app's own readers take
 * it: a character's rules through the parts' readers, a game through the reader Import uses.
 * What they refuse goes back to the model once (`ask-helper.ts`).
 */
import { readableRules } from '#lib/core/data/character-rules.ts';
import { variantOf, type FieldSpec } from '#lib/core/data/field-spec.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import type { ReminderLabel } from '#lib/core/data/types.ts';
import { isObject } from '#lib/core/data/validate.ts';
import { parseGame } from '#lib/core/modes/validate.ts';
import {
	blocksSaving,
	characterEntry,
	characterProblems,
	emptyCharacterFields,
	fieldsFromEntry
} from '#lib/core/rules/character-builder.ts';
import { builderRule } from '#lib/core/rules/character-builder-rules.ts';
import type { HelperAnswer, HelperKind } from './helper.ts';
import { helperRules, NEW_GAME_FILE } from './instructions.ts';

const LONGEST_REPLY = 1000;
const LONGEST_LINE = 200;
const MOST_LINES = 12;

export interface ReadAnswer extends HelperAnswer {
	/** What the app's readers refuse in the draft, each with where it is. */
	problems: string[];
}

/** People read these, and a dash in them looks machine-made. */
const plain = (text: string) => text.replace(/\s*[—–]\s*(?=\D)/g, ', ').trim();

/** Every text in it said plainly, its keys left alone. */
function plainly(value: unknown): unknown {
	if (typeof value === 'string') return plain(value);
	if (Array.isArray(value)) return value.map(plainly);
	if (isObject(value))
		return Object.fromEntries(Object.entries(value).map(([key, v]) => [plain(key), plainly(v)]));
	return value;
}

/** The one object in the answer, whatever the model wrote around it. */
function objectIn(text: string): Record<string, unknown> | undefined {
	try {
		const value: unknown = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
		return isObject(value) ? value : undefined;
	} catch {
		return undefined;
	}
}

const lines = (value: unknown): string[] =>
	Array.isArray(value)
		? value
				.filter((line): line is string => typeof line === 'string' && !!line.trim())
				.map((line) => line.trim().slice(0, LONGEST_LINE))
				.slice(0, MOST_LINES)
		: [];

/** Undefined when it isn't an answer at all. */
export function readAnswer(text: string, kind: HelperKind, game: Ruleset): ReadAnswer | undefined {
	const said = plainly(objectIn(text));
	if (!isObject(said)) return undefined;
	const key = kind === 'game' ? 'file' : 'character';
	// Models sometimes leave out the wrapping, or put the list inside it.
	const bare = kind === 'game' ? isObject(said.game) : typeof said.ability === 'string';
	const inner = isObject(said[key]) ? said[key] : bare ? said : undefined;
	const reply = typeof said.reply === 'string' ? said.reply.slice(0, LONGEST_REPLY) : '';
	const byHand = lines(said.unsupported ?? inner?.unsupported);
	if (!inner) return reply ? { reply, byHand, problems: [] } : undefined;
	const read = kind === 'game' ? readGame(inner) : readCharacter(inner, game);
	return { reply, byHand: [...byHand, ...read.byHand], draft: read.draft, problems: read.problems };
}

interface ReadDraft {
	draft?: Record<string, unknown>;
	byHand: string[];
	problems: string[];
}

/**
 * A rule the app can't read is left out of the draft, as it is of a script (`readableRules`), and
 * named among what the host runs, so one bad rule never costs the whole character.
 */
function readCharacter(raw: Record<string, unknown>, game: Ruleset): ReadDraft {
	const said = fieldsFromEntry(raw);
	const types = new Set(game.types.map((type) => type.id));
	const problems: string[] = [];
	if (!types.has(said.team))
		problems.push(`team: must be one of ${[...types].join(', ')}, not ${JSON.stringify(raw.team)}`);

	const rules: Record<string, unknown> = {};
	const byHand: string[] = [];
	const known = new Map(helperRules(game).map((rule) => [rule.key, rule]));
	const reminders = said.reminders as ReminderLabel[];
	const refuse = (key: string, found: string[]) => {
		problems.push(...found);
		const { label } = builderRule(key, game);
		if (known.has(key)) byHand.push(label);
	};
	const read = readableRules(said.rules ?? {}, reminders);
	for (const { key, problems: found } of read.dropped) refuse(key, found);
	for (const [key, value] of Object.entries(isObject(read.rules) ? read.rules : {})) {
		const rule = known.get(key);
		if (!rule) continue;
		const strange = strangeTypes(value, rule.field as FieldSpec, types);
		if (strange.length)
			refuse(
				key,
				strange.map((type) => `rules.${key}: the game has no type "${type}"`)
			);
		else rules[key] = value;
	}

	// Only what the Helper is asked to write: never a picture's address or a night number.
	const fields = {
		...emptyCharacterFields(),
		id: said.id,
		name: said.name,
		team: types.has(said.team) ? said.team : (game.types[0]?.id ?? said.team),
		ability: said.ability,
		flavor: said.flavor,
		reminders: said.reminders,
		remindersGlobal: said.remindersGlobal,
		firstNightReminder: said.firstNightReminder,
		otherNightReminder: said.otherNightReminder,
		...(Object.keys(rules).length ? { rules } : {})
	};
	const wrong = characterProblems(fields);
	for (const problem of wrong)
		problems.push(problem.kind === 'setup-unread' ? 'ability: no square brackets' : problem.kind);
	return { draft: blocksSaving(wrong) ? undefined : characterEntry(fields), byHand, problems };
}

/** Character types a rule names that neither the game nor the part has. */
function strangeTypes(value: unknown, spec: FieldSpec, types: ReadonlySet<string>): string[] {
	const inside = (sub: FieldSpec, values: readonly unknown[]) =>
		values.flatMap((v) => strangeTypes(v, sub, types));
	switch (spec.kind) {
		case 'enum':
		case 'enums':
			return (Array.isArray(value) ? value : [value]).filter(
				(v): v is string =>
					spec.open === true && typeof v === 'string' && !types.has(v) && !spec.values.includes(v)
			);
		case 'variants': {
			const at = spec.variants[variantOf(spec, value)];
			return at ? strangeTypes(value, at.spec, types) : [];
		}
		case 'list':
			return Array.isArray(value) ? inside(spec.of, value) : [];
		case 'byToken':
		case 'byKey':
		case 'byCharacter':
			return isObject(value) ? inside(spec.of, Object.values(value)) : [];
		case 'object':
			return isObject(value)
				? spec.fields.flatMap((field) =>
						value[field.key] === undefined ? [] : strangeTypes(value[field.key], field.spec, types)
					)
				: [];
		default:
			return [];
	}
}

function readGame(raw: Record<string, unknown>): ReadDraft {
	const { id, name, about, game } = raw;
	const parsed = parseGame({ ...NEW_GAME_FILE, id, name, ...(about ? { about } : {}), game });
	return parsed.ok
		? { draft: { ...parsed.game }, byHand: [], problems: [] }
		: { byHand: [], problems: parsed.issues };
}

/**
 * Puts a Helper's draft where the person was working. A draft that changes what is there (the
 * same id) keeps everything of it the Helper doesn't write, such as a picture or a game's own
 * characters; any other draft starts afresh. Either is marked `ai`, so Publish says AI helped.
 */
import { isObject } from '#lib/core/data/validate.ts';
import {
	characterEntry,
	fieldsFromEntry,
	fieldsId,
	type CharacterFields
} from '#lib/core/rules/character-builder.ts';
import { helperRules } from './draft-rules.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';

/** What an ask says of the character's game: the server has the app's own, and no one's Library. */
export const gameForAsk = (game: Ruleset): string | Ruleset =>
	game.id === MAIN_GAME.id ? game.id : game;

/**
 * What the Helper is sent of a character: only what it writes, so never a picture, which can be
 * megabytes, a night number, an almanac or who made it, since those are other people's names.
 */
export function characterToSend(now: CharacterFields, game: Ruleset): Record<string, unknown> {
	const written = new Set(helperRules(game).map((rule) => rule.key));
	const rules = Object.entries(now.rules ?? {}).filter(([key]) => written.has(key));
	const fields: CharacterFields = { ...now, image: '', rules: Object.fromEntries(rules) };
	for (const key of [
		'otherImages',
		'imageColour',
		'firstNight',
		'otherNight',
		'setup',
		'almanac',
		'credit',
		'ai'
	] as const)
		delete fields[key];
	if (!rules.length) delete fields.rules;
	return characterEntry(fields);
}

/** The same of a game; undefined for a game mode or a special rule, which it doesn't write. */
export function gameToSend(now: Record<string, unknown>): Record<string, unknown> | undefined {
	if (now.kind !== 'game' || !isObject(now.game)) return undefined;
	const { id, name, about, game } = now;
	return { id, name, ...(about ? { about } : {}), game };
}

export function characterWithDraft(
	now: CharacterFields,
	draft: Record<string, unknown>,
	game: Ruleset
): CharacterFields {
	const next: CharacterFields = { ...fieldsFromEntry(draft), ai: true };
	if (fieldsId(now) !== fieldsId(next)) return next;
	const written = new Set(helperRules(game).map((rule) => rule.key));
	const kept = Object.entries(now.rules ?? {}).filter(([key]) => !written.has(key));
	const rules = { ...Object.fromEntries(kept), ...next.rules };
	const fields: CharacterFields = { ...now, ...next, image: now.image };
	if (Object.keys(rules).length) fields.rules = rules;
	else delete fields.rules;
	return fields;
}

/** Whether the draft is this same game changed, not another one. */
export const changesGame = (now: Record<string, unknown>, draft: Record<string, unknown>) =>
	now.kind === 'game' && isObject(now.game) && now.id === draft.id;

export function gameWithDraft(
	now: Record<string, unknown>,
	draft: Record<string, unknown>
): Record<string, unknown> {
	if (!changesGame(now, draft)) return { ...draft, ai: true };
	const { id, name, about, game } = draft;
	return { ...now, id, name, ...(about ? { about } : {}), game, ai: true };
}

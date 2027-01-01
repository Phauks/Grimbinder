/**
 * Whether AI was used to make a Workshop item (Trevor, 2026-12-22: "Allow users to set if AI
 * was used in the creation of a workshop item, or perhaps an inverse"; mockups-14 A). Every
 * publish says No AI used, that AI only added it to the app (Trevor, 2026-12-23: made by people,
 * "but using AI to get in makes sense"), or that AI helped create it, and which parts it made.
 * The Workshop can't check it, so the page names who said so, and an admin may correct a false
 * one after a report.
 */
import { isObject } from '#lib/core/data/validate.ts';

/** What of an item AI may have made. */
export const AI_PARTS = ['words', 'pictures', 'sounds', 'rules'] as const;
/** Stated alone: people created the item, and AI only turned it into the app's file. */
export const AI_ADDED = 'app';
export type AiPart = (typeof AI_PARTS)[number] | typeof AI_ADDED;

/** What an item says; one from before Publish asked says nothing. */
export interface AiStatement {
	/** What AI made, or only `AI_ADDED`; empty when no AI was used. */
	parts: AiPart[];
	/** An admin's correction, which only an admin changes. */
	admin?: true;
}

/** How an item answers, as Search filters by it. */
export const AI_USES = ['none', AI_ADDED, 'used', 'unknown'] as const;
export type AiUse = (typeof AI_USES)[number];

export function aiUse(ai: AiStatement | undefined): AiUse {
	if (!ai) return 'unknown';
	if (ai.parts.includes(AI_ADDED)) return AI_ADDED;
	return ai.parts.length ? 'used' : 'none';
}

/**
 * What the Helper wrote of a file, as the builders mark it (`ai`) on a character or a game
 * wherever the file holds one: its words, and its rules where it has any.
 */
export function helperParts(file: unknown): AiPart[] {
	const made = new Set<AiPart>();
	const look = (value: unknown): void => {
		if (Array.isArray(value)) return value.forEach(look);
		if (!isObject(value)) return;
		if (value.ai === true) {
			made.add('words');
			if (isObject(value.rules) || isObject(value.game)) made.add('rules');
		}
		Object.values(value).forEach(look);
	};
	look(file);
	return AI_PARTS.filter((part) => made.has(part));
}

/** The parts a request names, in `AI_PARTS` order; undefined when they aren't a list of them. */
export function readAiParts(value: unknown): AiPart[] | undefined {
	if (Array.isArray(value) && value.length === 1 && value[0] === AI_ADDED) return [AI_ADDED];
	if (!Array.isArray(value) || new Set(value).size !== value.length) return undefined;
	if (!value.every((part) => (AI_PARTS as readonly unknown[]).includes(part))) return undefined;
	return AI_PARTS.filter((part) => value.includes(part));
}

/** `POST /api/workshop/items/<id>/ai`: what the item should say. */
export function readAiChange(body: unknown): AiPart[] | undefined {
	return isObject(body) ? readAiParts(body.parts) : undefined;
}

/** What the drop-down and the parts beside it say; undefined until that is an answer. */
export function answeredParts(
	use: AiUse | undefined,
	parts: readonly AiPart[]
): AiPart[] | undefined {
	if (use === 'none') return [];
	if (use === AI_ADDED) return [AI_ADDED];
	const made = parts.filter((part) => part !== AI_ADDED);
	return use === 'used' && made.length ? made : undefined;
}

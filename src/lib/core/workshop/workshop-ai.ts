/**
 * Whether AI was used to make a Workshop item (Trevor, 2026-12-22: "Allow users to set if AI
 * was used in the creation of a workshop item, or perhaps an inverse"; mockups-14 A). Every
 * publish says No AI used or AI used, and which parts AI made. The Workshop can't check it, so
 * the page names who said so, and an admin may correct a false one after a report.
 */
import { isObject } from '#lib/core/data/validate.ts';

/** What of an item AI may have made. */
export const AI_PARTS = ['words', 'pictures', 'sounds', 'rules'] as const;
export type AiPart = (typeof AI_PARTS)[number];

/** What an item says; one from before Publish asked says nothing. */
export interface AiStatement {
	/** What AI made; empty when no AI was used. */
	parts: AiPart[];
	/** An admin's correction, which only an admin changes. */
	admin?: true;
}

/** How an item answers, as Search filters by it. */
export const AI_USES = ['none', 'used', 'unknown'] as const;
export type AiUse = (typeof AI_USES)[number];

export function aiUse(ai: AiStatement | undefined): AiUse {
	if (!ai) return 'unknown';
	return ai.parts.length ? 'used' : 'none';
}

/** The parts a request names, in `AI_PARTS` order; undefined when they aren't a list of them. */
export function readAiParts(value: unknown): AiPart[] | undefined {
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
	return use === 'used' && parts.length ? [...parts] : undefined;
}

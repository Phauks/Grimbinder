/**
 * One ask of the Helper: the instructions, the talk so far and the draft to the model, its answer
 * through the app's readers, and once more with what they refused.
 */
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import { readGame } from '#lib/core/data/ruleset/read.ts';
import { isObject } from '#lib/core/data/validate.ts';
import {
	HELPER_LIMITS,
	helperChoice,
	type HelperAnswer,
	type HelperAsk,
	type HelperModel,
	type HelperTurn,
	type ModelMessage
} from './helper.ts';
import { helperInstructions } from './instructions.ts';
import { readAnswer } from './read-answer.ts';

/** The game an ask is about; undefined for one that doesn't read or that the app doesn't have. */
export function gameOfAsk({ game }: HelperAsk): Ruleset | undefined {
	if (game === undefined) return MAIN_GAME;
	if (typeof game === 'string') return rulesetById(game);
	const read = readGame(game);
	return read.ok ? read.ruleset : undefined;
}

/** What a person sent, cut to the limits; undefined when it isn't an ask. */
export function readAsk(raw: unknown): HelperAsk | undefined {
	if (!isObject(raw) || (raw.kind !== 'character' && raw.kind !== 'game')) return undefined;
	if (!Array.isArray(raw.turns)) return undefined;
	const turns = raw.turns.flatMap((turn): HelperTurn[] =>
		isObject(turn) &&
		(turn.by === 'person' || turn.by === 'helper') &&
		typeof turn.text === 'string' &&
		turn.text.trim()
			? [{ by: turn.by, text: turn.text.trim().slice(0, HELPER_LIMITS.text) }]
			: []
	);
	if (turns.at(-1)?.by !== 'person') return undefined;
	const draft = isObject(raw.draft) ? raw.draft : undefined;
	if (draft && JSON.stringify(draft).length > HELPER_LIMITS.draft) return undefined;
	const game = typeof raw.game === 'string' || isObject(raw.game) ? raw.game : undefined;
	if (typeof game === 'object' && JSON.stringify(game).length > HELPER_LIMITS.game)
		return undefined;
	return {
		kind: raw.kind,
		model: helperChoice(raw.model),
		// `gameOfAsk` reads it.
		...(game ? { game: game as string | Ruleset } : {}),
		turns: turns.slice(-HELPER_LIMITS.turns),
		...(draft ? { draft } : {})
	};
}

function messagesOf(ask: HelperAsk, game: Ruleset): ModelMessage[] {
	const last = ask.turns.length - 1;
	return [
		{ role: 'system', content: helperInstructions(ask.kind, game) },
		...ask.turns.map((turn, i): ModelMessage => ({
			role: turn.by === 'person' ? 'user' : 'assistant',
			content:
				i === last && ask.draft ? `DRAFT: ${JSON.stringify(ask.draft)}\n\n${turn.text}` : turn.text
		}))
	];
}

/**
 * Undefined when the model gave nothing the app can use, even the second time. Throws what the
 * model throws.
 */
export async function askHelper(
	model: HelperModel,
	ask: HelperAsk,
	game: Ruleset
): Promise<HelperAnswer | undefined> {
	const messages = messagesOf(ask, game);
	const text = await model.complete(messages);
	const first = readAnswer(text, ask.kind, game);
	if (first && !first.problems.length) return answerOf(first);
	const wrong = first
		? `The app can't read this:\n${first.problems.map((problem) => `- ${problem}`).join('\n')}\nCorrect only that, or leave the part out and name it in "unsupported".`
		: 'That was not one JSON object in the shape asked for.';
	const second = await model
		.complete([
			...messages,
			{ role: 'assistant', content: text },
			{ role: 'user', content: `${wrong} Answer again with the whole JSON object.` }
		])
		.catch((error: unknown) => {
			// The readable part of the first answer is worth more than an error.
			if (first?.draft) return '';
			throw error;
		});
	const again = readAnswer(second, ask.kind, game);
	const best = [again, first].find((answer) => answer && (answer.draft || !answer.problems.length));
	return best && answerOf(best);
}

const answerOf = ({ reply, draft, missing, byHand }: HelperAnswer): HelperAnswer => ({
	reply,
	...(draft ? { draft } : {}),
	missing,
	byHand
});

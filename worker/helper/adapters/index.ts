/**
 * Picks the Helper's model from the Worker's settings: `HELPER_MODEL`, or the one that did best
 * in our test of 2026-12-23 when it is unset. There is no Helper without the `AI` binding.
 */
import type { HelperModel } from '../../../src/lib/core/helper/helper.ts';
import { WorkersAiChat } from './workers-ai.ts';

export interface HelperModelEnv {
	AI?: Ai;
	/** Such as `workers-ai/@cf/thinkingmachines/inkling-2-small`. */
	HELPER_MODEL?: string;
}

const DEFAULT_MODEL = 'workers-ai/@cf/thinkingmachines/inkling-2-small';

/** The longest draft in our test was 1,900 tokens, thinking included. */
const MOST_TOKENS = 6000;

/**
 * `about`: what the ask is for, the same for everyone who is sent the same instructions.
 * `mostTokens`: the longest answer it may give.
 */
export function helperModel(
	env: HelperModelEnv,
	about: string,
	mostTokens = MOST_TOKENS
): HelperModel | undefined {
	const [, id] = /^workers-ai\/(.+)$/.exec(env.HELPER_MODEL ?? DEFAULT_MODEL) ?? [];
	return id && env.AI ? new WorkersAiChat(env.AI, id, about, mostTokens) : undefined;
}

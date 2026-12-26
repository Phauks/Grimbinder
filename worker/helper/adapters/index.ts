/**
 * The Helper's models. A draft is written by the one the person chose (`ai-gateway.ts`), with one
 * that Cloudflare runs itself as the backup; translations always go to that one. It is
 * `HELPER_MODEL`, or the best of those in our test of 2026-12-23 when that is unset. There is no
 * Helper without the `AI` binding.
 */
import type { HelperChoice, HelperModel } from '../../../src/lib/core/helper/helper.ts';
import { GatewayChat } from './ai-gateway.ts';
import { WithBackup } from './with-backup.ts';
import { WorkersAiChat } from './workers-ai.ts';

export interface HelperModelEnv {
	AI?: Ai;
	/** A chat model on Workers AI, such as `@cf/thinkingmachines/inkling-2-small`. */
	HELPER_MODEL?: string;
}

const OUR_MODEL = '@cf/thinkingmachines/inkling-2-small';

/** The longest draft in our tests was 1,900 tokens, thinking included. */
const DRAFT_TOKENS = 6000;
/** The most text a translation asks for (`TRANSLATE_LIMITS`) came back in about 7,000. */
const TRANSLATION_TOKENS = 14_000;

/** `about`: what the ask is for, the same for everyone who is sent the same instructions. */
const ours = (env: HelperModelEnv, ai: Ai, about: string, mostTokens: number) =>
	new WorkersAiChat(ai, env.HELPER_MODEL ?? OUR_MODEL, about, mostTokens);

export function draftModel(
	env: HelperModelEnv,
	choice: HelperChoice,
	about: string
): WithBackup | undefined {
	const { AI: ai } = env;
	return (
		ai &&
		new WithBackup(new GatewayChat(ai, choice, DRAFT_TOKENS), () =>
			ours(env, ai, about, DRAFT_TOKENS)
		)
	);
}

export function translationModel(env: HelperModelEnv): HelperModel | undefined {
	return env.AI && ours(env, env.AI, 'translate', TRANSLATION_TOKENS);
}

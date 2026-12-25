/**
 * A chat model on Workers AI, for the Helper's port (src/lib/core/helper/helper.ts), one per ask.
 * Cloudflare doesn't train on what is sent, nor keep it past the answer unless the law or its
 * safety rules make it (developers.cloudflare.com/workers-ai/platform/data-usage/). These calls
 * need no `gateway`, so nothing of AI Gateway's can store the text.
 */
import type { HelperModel, ModelMessage } from '../../../src/lib/core/helper/helper.ts';

/** For one ask, its second try included; under load a try took up to 35 seconds. */
const TIMEOUT_MS = 50_000;

interface ChatAnswer {
	choices?: { message?: { content?: unknown } }[];
}

export class WorkersAiChat implements HelperModel {
	readonly model: string;
	readonly #ai: Ai;
	readonly #id: string;
	readonly #about: string;
	readonly #mostTokens: number;
	readonly #deadline = AbortSignal.timeout(TIMEOUT_MS);

	constructor(ai: Ai, id: string, about: string, mostTokens: number) {
		this.#ai = ai;
		this.#id = id;
		this.#about = about;
		this.#mostTokens = mostTokens;
		this.model = `workers-ai/${id}`;
	}

	async complete(messages: readonly ModelMessage[]): Promise<string> {
		const answer = (await this.#ai.run(
			this.#id as keyof AiModels,
			{
				messages,
				reasoning_effort: 'low',
				response_format: { type: 'json_object' },
				max_tokens: this.#mostTokens
			} as never,
			{
				// Sends the same instructions to the machine that has read them already, which costs a
				// third as much (developers.cloudflare.com/workers-ai/features/prompt-caching/).
				extraHeaders: { 'x-session-affinity': `helper-${this.#about}` },
				signal: this.#deadline
			}
		)) as ChatAnswer;
		const text = answer.choices?.[0]?.message?.content;
		if (typeof text !== 'string' || !text.trim()) throw new Error(`${this.model} said nothing`);
		return text;
	}
}

/**
 * A chat model on Workers AI, for the Helper's port (src/lib/core/helper/helper.ts), one per ask.
 * Cloudflare doesn't train on what is sent, nor keep it past the answer unless the law or its
 * safety rules make it (developers.cloudflare.com/workers-ai/platform/data-usage/). Never give the
 * call a `gateway`: AI Gateway's logs and cache store the text.
 */
import type { HelperModel, ModelMessage } from '../../../src/lib/core/helper/helper.ts';

/** The longest answer in our test was 1,900 tokens, thinking included. */
const MOST_TOKENS = 6000;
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
	readonly #deadline = AbortSignal.timeout(TIMEOUT_MS);

	constructor(ai: Ai, id: string, about: string) {
		this.#ai = ai;
		this.#id = id;
		this.#about = about;
		this.model = `workers-ai/${id}`;
	}

	async complete(messages: readonly ModelMessage[]): Promise<string> {
		const answer = (await this.#ai.run(
			this.#id as keyof AiModels,
			{
				messages,
				reasoning_effort: 'low',
				response_format: { type: 'json_object' },
				max_tokens: MOST_TOKENS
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

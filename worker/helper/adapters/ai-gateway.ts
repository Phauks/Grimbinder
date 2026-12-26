/**
 * The models people choose between, for the Helper's port (src/lib/core/helper/helper.ts), one per
 * ask. Cloudflare passes each call to the model's maker and pays for it from credits loaded ahead
 * (developers.cloudflare.com/ai-gateway/features/unified-billing/), so no key of theirs is ours to
 * keep.
 *
 * The gateway was made for the Helper alone, with its logs and cache off, zero data retention on
 * and each model kept to its own maker. Those are its settings on Cloudflare; what a call can say
 * itself is said here too. A call never says who asked: that would be logged.
 */
import {
	type HelperChoice,
	type HelperModel,
	ModelDeclined,
	type ModelMessage
} from '../../../src/lib/core/helper/helper.ts';

const GATEWAY = 'grim-games-helper';

/** For one ask, its second try included, which leaves someone time to wait for the backup. */
const TIMEOUT_MS = 30_000;

interface Maker {
	id: string;
	/** The maker's own servers, as AI Gateway names them; others may serve the same model. */
	provider: string;
	input: (messages: readonly ModelMessage[], mostTokens: number) => object;
	read: (answer: unknown) => { text?: unknown; declined?: boolean };
}

interface GptAnswer {
	choices?: { finish_reason?: string; message?: { content?: unknown; refusal?: unknown } }[];
}
interface ClaudeAnswer {
	stop_reason?: string;
	content?: { type: string; text?: string }[];
}

const MAKERS: Record<HelperChoice, Maker> = {
	gpt: {
		id: 'openai/gpt-6-luna',
		provider: 'openai',
		input: (messages, mostTokens) => ({
			messages,
			max_completion_tokens: mostTokens,
			reasoning_effort: 'low',
			response_format: { type: 'json_object' }
		}),
		read: (answer) => {
			const [choice] = (answer as GptAnswer).choices ?? [];
			return {
				text: choice?.message?.content,
				declined: !!choice?.message?.refusal || choice?.finish_reason === 'content_filter'
			};
		}
	},
	haiku: {
		id: 'anthropic/claude-haiku-5.5',
		provider: 'anthropic',
		input: (messages, mostTokens) => ({
			// The instructions are the same for everyone, and cost a tenth once read.
			system: messages
				.filter(({ role }) => role === 'system')
				.map(({ content }) => ({
					type: 'text',
					text: content,
					cache_control: { type: 'ephemeral' }
				})),
			messages: messages.filter(({ role }) => role !== 'system'),
			max_tokens: mostTokens,
			output_config: { effort: 'low' }
		}),
		read: (answer) => {
			const { content = [], stop_reason } = answer as ClaudeAnswer;
			return {
				text: content.map(({ type, text }) => (type === 'text' ? text : '')).join(''),
				declined: stop_reason === 'refusal'
			};
		}
	}
};

export class GatewayChat implements HelperModel {
	readonly model: string;
	readonly #ai: Ai;
	readonly #maker: Maker;
	readonly #mostTokens: number;
	readonly #deadline = AbortSignal.timeout(TIMEOUT_MS);

	constructor(ai: Ai, choice: HelperChoice, mostTokens: number) {
		this.#ai = ai;
		this.#maker = MAKERS[choice];
		this.#mostTokens = mostTokens;
		this.model = this.#maker.id;
	}

	async complete(messages: readonly ModelMessage[]): Promise<string> {
		const { id, provider, input, read } = this.#maker;
		const answer: unknown = await this.#ai.run(
			id as keyof AiModels,
			input(messages, this.#mostTokens) as never,
			{
				gateway: { id: GATEWAY, collectLog: false, skipCache: true },
				extraHeaders: { 'cf-aig-allowed-providers': provider },
				signal: this.#deadline
			}
		);
		const { text, declined } = read(answer);
		if (declined) throw new ModelDeclined(`${id} declined`);
		if (typeof text !== 'string' || !text.trim()) throw new Error(`${id} said nothing`);
		return text;
	}
}

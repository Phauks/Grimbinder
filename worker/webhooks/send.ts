/**
 * Sending one message to a webhook's address. Nothing but our message and its signature goes, no
 * redirect is followed, and of the answer only whether it took the message is kept.
 */
import {
	webhookHeaders,
	type WebhookMessage
} from '../../src/lib/core/protocol/account/webhooks.ts';

/** Standard Webhooks asks for 15 to 30 seconds. */
const ANSWER_MS = 15_000;
/** What of an answer to a check is read: the challenge, with room to spare. */
const CHECK_BYTES = 1_000;

export type Delivery = 'arrived' | 'failed' | 'gone';

async function post(
	to: { address: string; secret: string },
	id: string,
	message: WebhookMessage
): Promise<Response> {
	const body = JSON.stringify(message);
	const seconds = Math.floor(Date.now() / 1000);
	return fetch(to.address, {
		method: 'POST',
		redirect: 'manual',
		signal: AbortSignal.timeout(ANSWER_MS),
		headers: {
			'Content-Type': 'application/json',
			...(await webhookHeaders(to.secret, id, seconds, body))
		},
		body
	});
}

/** The start of an answer, as text. */
async function startOf(response: Response): Promise<string> {
	const reader = response.body?.getReader();
	const words = new TextDecoder();
	let text = '';
	while (reader && text.length < CHECK_BYTES) {
		const { done, value } = await reader.read();
		if (done) break;
		text += words.decode(value, { stream: true });
	}
	await reader?.cancel();
	return text.slice(0, CHECK_BYTES);
}

export async function deliver(
	to: { address: string; secret: string },
	id: string,
	message: WebhookMessage
): Promise<Delivery> {
	try {
		const response = await post(to, id, message);
		await response.body?.cancel();
		return response.ok ? 'arrived' : response.status === 410 ? 'gone' : 'failed';
	} catch {
		return 'failed';
	}
}

/** Whether the address answers a check with its challenge, so nobody signs up someone else's. */
export async function answersCheck(to: { address: string; secret: string }): Promise<boolean> {
	const challenge = crypto.randomUUID();
	try {
		const response = await post(to, `msg_${crypto.randomUUID()}`, {
			type: 'webhook.check',
			timestamp: new Date().toISOString(),
			data: { challenge }
		});
		if (!response.ok) {
			await response.body?.cancel();
			return false;
		}
		const answer = (await startOf(response)).trim();
		if (answer === challenge) return true;
		const read = JSON.parse(answer) as { challenge?: unknown } | null;
		return read?.challenge === challenge;
	} catch {
		return false;
	}
}

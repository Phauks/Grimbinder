import { describe, expect, it } from 'vitest';
import { BRAND } from '#lib/core/brand.ts';
import {
	MAX_WEBHOOK_ADDRESS,
	newWebhookSecret,
	readWebhook,
	readWebhookAddress,
	readWebhookEvents,
	webhookHeaders,
	webhookRetry
} from './webhooks.ts';

describe('a webhook’s address', () => {
	it.each([
		['https://bot.example.com/games?key=1', 'https://bot.example.com/games?key=1'],
		[' https://Bot.Example.com/a#part ', 'https://bot.example.com/a'],
		['https://bot.example.com:443/', 'https://bot.example.com/'],
		['https://xn--bcher-kva.example/', 'https://xn--bcher-kva.example/']
	])('reads %s', (typed, read) => expect(readWebhookAddress(typed)).toBe(read));

	it.each([
		'http://bot.example.com/',
		'https://bot.example.com:8443/',
		'https://me:secret@bot.example.com/',
		'https://localhost/',
		'https://bot.localhost/',
		'https://printer.local/',
		'https://db.internal/',
		'https://intranet/',
		'https://127.0.0.1/',
		'https://2130706433/',
		'https://0x7f.1/',
		'https://10.0.0.8/',
		'https://[::1]/',
		'https://[::ffff:10.0.0.1]/',
		`https://${BRAND.domain}/api/news`,
		`https://www.${BRAND.domain}./`,
		`https://${BRAND.formerDomains[0]}/`,
		'https://preview.example.dev/',
		`https://bot.example.com/${'a'.repeat(MAX_WEBHOOK_ADDRESS)}`,
		'bot.example.com',
		42
	])('refuses %s', (typed) =>
		expect(readWebhookAddress(typed, 'preview.example.dev')).toBeUndefined()
	);
});

describe('a webhook as sent', () => {
	it('needs a name, an address and an event we have', () => {
		const good = { name: ' Bot ', address: 'https://a.example/', events: ['news.post'] };
		expect(readWebhook(good)).toEqual({ ...good, name: 'Bot' });
		for (const bad of [{ name: '' }, { address: 'x' }, { events: [] }, { events: ['friend.on'] }])
			expect(readWebhook({ ...good, ...bad })).toBeUndefined();
	});

	it('keeps each event once, in our order', () => {
		expect(readWebhookEvents(['news.post', 'game.opened', 'news.post'])).toEqual([
			'game.opened',
			'news.post'
		]);
	});
});

describe('signing', () => {
	it('matches the example of Standard Webhooks’ own libraries', async () => {
		const headers = await webhookHeaders(
			'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw',
			'msg_p5jXN8AQM9LWM0D4loKWxJek',
			1614265330,
			'{"test": 2432232314}'
		);
		expect(headers['webhook-signature']).toBe('v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=');
	});

	it('makes a new secret each time, of 32 bytes', () => {
		const [one, two] = [newWebhookSecret(), newWebhookSecret()];
		expect(one).toMatch(/^whsec_[A-Za-z0-9+/]{43}=$/);
		expect(one).not.toBe(two);
	});
});

it('tries again less and less often, then gives up', () => {
	const waits = [1, 2, 3, 4, 5, 6, 7].map(webhookRetry);
	expect(waits).toEqual([...waits].sort((a, b) => a! - b!));
	expect(webhookRetry(8)).toBeUndefined();
});

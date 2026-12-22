import { describe, expect, it } from 'vitest';
import { discordLink } from './call-link.ts';

describe('a link to a call on Discord', () => {
	it('is an invite or a channel, with or without https', () => {
		expect(discordLink('https://discord.gg/aB3-xyz')).toBe('https://discord.gg/aB3-xyz');
		expect(discordLink('  discord.gg/aB3xyz ')).toBe('https://discord.gg/aB3xyz');
		expect(discordLink('https://discord.com/invite/aB3xyz')).toBe(
			'https://discord.com/invite/aB3xyz'
		);
		expect(discordLink('https://discord.com/channels/123456789012/210987654321')).toBe(
			'https://discord.com/channels/123456789012/210987654321'
		);
		expect(discordLink('https://ptb.discord.com/channels/@me/210987654321')).toBe(
			'https://ptb.discord.com/channels/@me/210987654321'
		);
	});

	it('drops what follows the address', () => {
		expect(discordLink('https://discord.gg/aB3xyz?event=1#x')).toBe('https://discord.gg/aB3xyz');
	});

	it.each([
		'',
		'discord',
		'http://discord.gg/aB3xyz',
		'javascript:alert(1)//discord.gg/abc',
		'https://discord.gg.example.com/aB3xyz',
		'https://example.com/discord.gg/aB3xyz',
		'https://discord.gg@example.com/aB3xyz',
		'https://user@discord.gg/aB3xyz',
		'https://discord.gg:8443/aB3xyz',
		'https://discord.gg/',
		'https://discord.com/login',
		'https://discord.com/oauth2/authorize?client_id=1',
		'https://discord.com/api/webhooks/123456789012/secret',
		`https://discord.gg/${'a'.repeat(400)}`,
		undefined,
		7
	])('is never %s', (raw) => {
		expect(discordLink(raw)).toBeUndefined();
	});
});

import { describe, expect, it } from 'vitest';
import { linkFacts, MAX_LINK_LENGTH, MAX_LINKS, parseLink, parseLinks } from './links.ts';

describe('profile links', () => {
	it('takes a page on a site over https, with or without the scheme typed', () => {
		expect(parseLink('https://www.twitch.tv/lanternjo')).toBe('https://www.twitch.tv/lanternjo');
		expect(parseLink('  youtube.com/@lanternjo ')).toBe('https://youtube.com/@lanternjo');
		expect(parseLink('HTTPS://Example.com')).toBe('https://example.com/');
	});

	it.each([
		['another scheme', 'http://example.com'],
		['code', 'javascript:alert(1)'],
		['data', 'data:text/html,hi'],
		['a user name in front of the real host', 'https://youtube.com@evil.example/'],
		['a password', 'https://a:b@example.com'],
		['a port', 'https://example.com:8443/'],
		['a network address', 'https://127.0.0.1/'],
		['a network address as one number', 'https://2130706433/'],
		['a longer network address', 'https://[::1]/'],
		['a name with no site', 'https://localhost/'],
		['a host ending in a dot', 'https://youtube.com./@a'],
		['nothing', '   '],
		['words', 'my channel'],
		['not text', 42],
		['an address too long to read', `https://example.com/${'a'.repeat(MAX_LINK_LENGTH)}`]
	])('refuses %s', (_, raw) => {
		expect(parseLink(raw)).toBeUndefined();
	});

	it('knows a site by its exact host, and never one that only looks like it', () => {
		expect(linkFacts('https://m.youtube.com/@a').site).toBe('youtube');
		expect(linkFacts('https://discord.gg/abc').site).toBe('discord');
		expect(linkFacts('https://notyoutube.com/@a').site).toBeUndefined();
		expect(linkFacts('https://youtube.com.evil.example/@a')).toEqual({
			host: 'youtube.com.evil.example',
			address: 'youtube.com.evil.example/@a'
		});
	});

	it('drops what follows a known page: who shared it, or another site to go on to', () => {
		expect(parseLink('https://youtube.com/redirect?q=https://evil.example')).toBe(
			'https://youtube.com/redirect'
		);
		expect(parseLink('https://youtu.be/abc?si=me#t=1')).toBe('https://youtu.be/abc');
		expect(parseLink('https://www.youtube.com/playlist?list=PL1&si=me')).toBe(
			'https://www.youtube.com/playlist?list=PL1'
		);
		expect(parseLink('https://example.com/?page=2')).toBe('https://example.com/?page=2');
	});

	it('shows a look-alike in another alphabet as it is', () => {
		const link = parseLink('https://yоutube.com/@a')!; // the first o is Cyrillic
		expect(linkFacts(link)).toEqual({
			host: 'xn--yutube-wqf.com',
			address: 'xn--yutube-wqf.com/@a'
		});
	});

	it('says where a link goes without the parts everyone has', () => {
		expect(linkFacts('https://www.twitch.tv/lanternjo/').address).toBe('twitch.tv/lanternjo');
		expect(linkFacts('https://lanternjo.example/').address).toBe('lanternjo.example');
	});

	it('keeps each link once, up to the limit', () => {
		expect(parseLinks('nope')).toBeUndefined();
		expect(parseLinks([null, 'http://a.example'])).toBeUndefined();
		expect(parseLinks(['a.example', 'https://a.example/', 'javascript:1'])).toEqual([
			'https://a.example/'
		]);
		const many = Array.from({ length: MAX_LINKS + 2 }, (_, i) => `site${i}.example`);
		expect(parseLinks(many)).toHaveLength(MAX_LINKS);
	});
});

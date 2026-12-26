/**
 * The addresses an API key works from (Trevor, 2026-12-19, after Cloudflare's client IP
 * address filtering): a list of IPv4 or IPv6 ranges in CIDR form, such as `203.0.113.0/24` or
 * `2001:db8::/32`; a bare address is a range of one. The server checks the address each request
 * comes from (Cloudflare's `CF-Connecting-IP`).
 */
import { MAX_KEY_ADDRESSES } from './account-keys.ts';

interface Range {
	v6: boolean;
	/** The range's first address, as a number. */
	start: bigint;
	prefix: number;
}

function parseV4(text: string): bigint | undefined {
	const parts = text.split('.');
	if (parts.length !== 4) return undefined;
	let value = 0n;
	for (const part of parts) {
		if (!/^\d{1,3}$/.test(part) || Number(part) > 255) return undefined;
		value = (value << 8n) | BigInt(Number(part));
	}
	return value;
}

function parseV6(text: string): bigint | undefined {
	const halves = text.split('::');
	if (halves.length > 2) return undefined;
	const groups = (half: string) => (half === '' ? [] : half.split(':'));
	const head = groups(halves[0]);
	const tail = halves.length === 2 ? groups(halves[1]) : [];
	// An IPv4 address may end it (`::ffff:192.0.2.1`), standing for two groups.
	const last = (halves.length === 2 ? tail : head).at(-1);
	const v4 = last?.includes('.') ? parseV4(last) : undefined;
	if (last?.includes('.')) {
		if (v4 === undefined) return undefined;
		(halves.length === 2 ? tail : head).splice(
			-1,
			1,
			(v4 >> 16n).toString(16),
			(v4 & 0xffffn).toString(16)
		);
	}
	const missing = 8 - head.length - tail.length;
	if (halves.length === 2 ? missing < 1 : missing !== 0) return undefined;
	let value = 0n;
	for (const group of [...head, ...Array<string>(missing).fill('0'), ...tail]) {
		if (!/^[0-9a-f]{1,4}$/i.test(group)) return undefined;
		value = (value << 16n) | BigInt(parseInt(group, 16));
	}
	return value;
}

function parseRange(text: string): Range | undefined {
	const [address, prefixText, ...rest] = text.trim().split('/');
	if (rest.length > 0 || !address) return undefined;
	const v6 = address.includes(':');
	const value = v6 ? parseV6(address) : parseV4(address);
	if (value === undefined) return undefined;
	const bits = v6 ? 128 : 32;
	if (prefixText !== undefined && !/^\d{1,3}$/.test(prefixText)) return undefined;
	const prefix = prefixText === undefined ? bits : Number(prefixText);
	if (prefix > bits) return undefined;
	const host = (1n << BigInt(bits - prefix)) - 1n;
	return { v6, start: value & ~host, prefix };
}

function rangeText({ v6, start, prefix }: Range): string {
	if (!v6) {
		const parts = [24n, 16n, 8n, 0n].map((shift) => String((start >> shift) & 0xffn));
		return `${parts.join('.')}/${prefix}`;
	}
	const groups = Array.from({ length: 8 }, (_, i) =>
		((start >> BigInt((7 - i) * 16)) & 0xffffn).toString(16)
	);
	return `${groups.join(':')}/${prefix}`;
}

/** One range as written to the server, `address/prefix`; undefined when it isn't one. */
export function readAddress(text: string): string | undefined {
	const range = parseRange(text);
	return range && rangeText(range);
}

/** A typed list, split at commas, spaces or new lines; undefined when any entry isn't a range. */
export function parseAddressList(text: string): string[] | undefined {
	const entries = text.split(/[\s,]+/).filter(Boolean);
	if (entries.length === 0 || entries.length > MAX_KEY_ADDRESSES) return undefined;
	const ranges = entries.map(readAddress);
	if (ranges.some((range) => range === undefined)) return undefined;
	return [...new Set(ranges as string[])];
}

/** A key's addresses as sent: null for any, or 1 to MAX_KEY_ADDRESSES ranges. */
export function readAddresses(value: unknown): string[] | null | undefined {
	if (value === null || value === undefined) return null;
	if (!Array.isArray(value) || !value.every((entry) => typeof entry === 'string')) {
		return undefined;
	}
	return parseAddressList(value.join(','));
}

/** Whether `address` is in any of `ranges` (as `readAddresses` keeps them). */
export function addressAllowed(address: string | null, ranges: readonly string[]): boolean {
	const ip = address ? parseRange(address) : undefined;
	if (!ip) return false;
	return ranges.some((text) => {
		const range = parseRange(text);
		if (!range || range.v6 !== ip.v6) return false;
		const bits = ip.v6 ? 128 : 32;
		return ip.start >> BigInt(bits - range.prefix) === range.start >> BigInt(bits - range.prefix);
	});
}

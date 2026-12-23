/** Web addresses in what people write, to show as links with the address itself as the words. */
import { outsideLink } from './outside-link.ts';

/** A stretch of text, or an address with where it goes. */
export type TextPart = { text: string; href?: string };

/** An `https` address up to a space, a quote or an angle bracket. */
const ADDRESS = /https:\/\/[^\s<>"“”]+/gi;

/** What ends a sentence or closes a bracket after an address, rather than being part of it. */
function trimmed(address: string): string {
	let end = address.replace(/[.,;:!?'’*_]+$/, '');
	while (end.endsWith(')') && end.split(')').length > end.split('(').length) {
		end = end.slice(0, -1).replace(/[.,;:!?'’*_]+$/, '');
	}
	return end;
}

export function webLinks(text: string): TextPart[] {
	const parts: TextPart[] = [];
	let from = 0;
	for (const match of text.matchAll(ADDRESS)) {
		const address = trimmed(match[0]);
		const link = outsideLink(address);
		if (!link) continue;
		if (match.index > from) parts.push({ text: text.slice(from, match.index) });
		parts.push({ text: address, href: link.href });
		from = match.index + address.length;
	}
	if (from < text.length) parts.push({ text: text.slice(from) });
	return parts;
}

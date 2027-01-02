/**
 * Reads and writes the XML makers describe their screens in
 * (https://api.tabletopsimulator.com/ui/introUI/). It is read as their game does, forgivingly: a
 * tag left open closes with the one it is in, and what can't be read is left out.
 */
export interface XmlNode {
	tag: string;
	attributes: Record<string, string>;
	text: string;
	children: XmlNode[];
}

/** A screen past these is cut off. */
const MAX_NODES = 10_000;
const MAX_DEPTH = 40;

const TOKEN =
	/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<\/\s*([\w:.-]+)\s*>|<([\w:.-]+)((?:[^<>"']|"[^"]*"|'[^']*')*)>|([^<]+)|</g;
/** Marks on a part of some words, which are written the same as elements. */
const MARKS = new Set(['b', 'i', 'color', 'size', 'textcolor', 'textsize', 'br']);
const ATTRIBUTE = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

const plain = (text: string): string =>
	text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(\w{2,4}));/gi, (all, ten, hex, name) => {
		if (name) return ENTITIES[name.toLowerCase()] ?? all;
		const code = ten ? Number(ten) : parseInt(hex, 16);
		return code <= 0x10ffff ? String.fromCodePoint(code) : all;
	});

export function readXml(text: string): XmlNode[] {
	const top: XmlNode = { tag: '', attributes: {}, text: '', children: [] };
	const open = [top];
	let count = 0;
	for (const [, data, closing, tag, rest = '', words] of text.matchAll(TOKEN)) {
		const inside = open[open.length - 1];
		if (data !== undefined) inside.text += data;
		else if (words) inside.text += plain(words);
		else if (MARKS.has((tag ?? closing ?? '').toLowerCase()))
			inside.text += tag?.toLowerCase() === 'br' ? '\n' : '';
		else if (closing) {
			const at = open.findLastIndex((node) => node.tag.toLowerCase() === closing.toLowerCase());
			if (at > 0) open.length = at;
		} else if (tag && ++count <= MAX_NODES) {
			const attributes: Record<string, string> = {};
			for (const [, name, double, single] of rest.matchAll(ATTRIBUTE))
				attributes[name] = plain(double ?? single);
			const node = { tag, attributes, text: '', children: [] };
			inside.children.push(node);
			if (!rest.trimEnd().endsWith('/') && open.length < MAX_DEPTH) open.push(node);
		}
	}
	const tidy = (node: XmlNode): XmlNode => ({
		...node,
		text: node.text.trim(),
		children: node.children.map(tidy)
	});
	return tidy(top).children;
}

/** All of them, and what is in each. */
export function* everyNode(nodes: readonly XmlNode[]): Generator<XmlNode> {
	for (const node of nodes) {
		yield node;
		yield* everyNode(node.children);
	}
}

/**
 * The function an `onClick` or such names: `start`, `start(easy)` or `Global/start`. `whose` is
 * the GUID of the object it is a function of, where it isn't the screen's own.
 */
export function calledBy(
	handler: string
): { whose?: 'table' | (string & {}); name: string; told?: string } | undefined {
	const [, whose, name, given] =
		/^\s*(?:([^/()]+)\/)?\s*([^/()]+?)\s*(?:\(([\s\S]*)\))?\s*$/.exec(handler) ?? [];
	if (!name) return undefined;
	const own = whose?.trim();
	return { whose: own?.toLowerCase() === 'global' ? 'table' : own, name, told: given?.trim() };
}

const safe = (text: string): string =>
	text
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;');

export const writeXml = (nodes: readonly XmlNode[]): string =>
	nodes
		.map(({ tag, attributes, text, children }) => {
			const own = Object.entries(attributes).map(([name, value]) => ` ${name}="${safe(value)}"`);
			return `<${tag}${own.join('')}>${safe(text)}${writeXml(children)}</${tag}>`;
		})
		.join('\n');

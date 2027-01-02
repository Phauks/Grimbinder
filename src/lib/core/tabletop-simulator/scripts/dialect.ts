/**
 * Tabletop Simulator runs its scripts in MoonSharp, which takes a little more than Lua does
 * (https://www.moonsharp.org/moonluadifferences.html). The two extras its makers use are written
 * out here as plain Lua: `!=` for `~=`, and `|x| x + 1` for a function that gives one value. It
 * also has one kind of number, a fraction, where the Lua here counts whole numbers in 32 bits and
 * starts again past 2,147,483,647. So a whole number is written as a fraction, `5.0` for `5`:
 * a sum of one is a fraction too. The prelude does the same for what Lua's own commands answer.
 */

/** A piece of the text: `code` may be changed, a string or a comment is left alone. */
export interface Token {
	text: string;
	kind: 'space' | 'quiet' | 'name' | 'symbol';
}

const LONG = /\[(=*)\[/y;
const PARTS: [Token['kind'], RegExp][] = [
	['space', /\s+/y],
	['name', /[A-Za-z_][A-Za-z0-9_]*|0[xX][0-9a-fA-F.]+|[0-9.]*[0-9][0-9.]*(?:[eE][+-]?[0-9]+)?/y],
	['quiet', /"(?:\\[\s\S]|[^"\\\n])*"?|'(?:\\[\s\S]|[^'\\\n])*'?/y],
	['symbol', /\.\.\.|\.\.|[=~!<>]=|[\s\S]/y]
];

function longEnd(source: string, from: number): number | undefined {
	LONG.lastIndex = from;
	const open = LONG.exec(source);
	if (!open) return undefined;
	const end = source.indexOf(`]${open[1]}]`, from);
	return end < 0 ? source.length : end + open[1].length + 2;
}

/** A script's text in pieces that put together are all of it. */
export function tokens(source: string): Token[] {
	const out: Token[] = [];
	let at = 0;
	const take = (kind: Token['kind'], end: number) => {
		out.push({ kind, text: source.slice(at, end) });
		at = end;
	};
	while (at < source.length) {
		if (source.startsWith('--', at)) {
			const line = source.indexOf('\n', at);
			take('quiet', longEnd(source, at + 2) ?? (line < 0 ? source.length : line));
			continue;
		}
		const end = longEnd(source, at);
		if (end !== undefined) {
			take('quiet', end);
			continue;
		}
		for (const [kind, part] of PARTS) {
			part.lastIndex = at;
			const found = part.exec(source);
			if (!found) continue;
			take(kind, at + found[0].length);
			break;
		}
	}
	return out;
}

const WHOLE = /^(?:[0-9]+|0[xX][0-9a-fA-F]+)$/;
const asFraction = (text: string) => (/^0[xX]/.test(text) ? String(BigInt(text)) : text) + '.0';

const OPENS = new Set(['(', '{', '[']);
const CLOSES = new Set([')', '}', ']']);
/** A word that opens a block ended by `end`, so a function inside a short one is read whole. */
const BLOCKS = new Set(['function', 'do', 'then']);
/** What a value may follow, so a bar after it starts a short function. */
const BEFORE_VALUE = new Set(['(', ',', '=', '{', '[', ';', 'return', 'and', 'or', 'not', '==']);
const JOINS = new Set([
	...['+', '-', '*', '/', '%', '^', '..', '==', '~=', '!=', '<', '>', '<=', '>=', '.', ':'],
	...['and', 'or', '(', '[']
]);

/** This script as plain Lua. */
export function plainLua(source: string): string {
	const all = tokens(source.replace(/^\uFEFF/, ''));
	const isGap = ({ kind, text }: Token) => kind === 'space' || text.startsWith('--');
	const next = (from: number) => {
		let at = from;
		while (at < all.length && isGap(all[at])) at++;
		return at;
	};

	/** The text from `from` to where `ends` says so, and where that is. */
	const written = (from: number, inShort: boolean): { text: string; at: number } => {
		let text = '';
		let depth = 0;
		let blocks = 0;
		let before: Token | undefined;
		let at = from;
		while (at < all.length) {
			const token = all[at];
			if (inShort && !depth && !blocks) {
				if (CLOSES.has(token.text) || token.text === ',' || token.text === ';') break;
				if (token.kind === 'name' && /^(?:end|then|do|else|elseif|until)$/.test(token.text)) break;
				// It goes on over a line only where the next one can't start by itself.
				if (token.kind === 'space' && token.text.includes('\n') && before) {
					const after = all[next(at)];
					if (!JOINS.has(before.text) && !(after && JOINS.has(after.text) && after.text !== '('))
						break;
				}
			}
			if (token.text === '|' && (!before || BEFORE_VALUE.has(before.text))) {
				let close = at + 1;
				while (close < all.length && all[close].text !== '|') close++;
				const names = all
					.slice(at + 1, close)
					.map((t) => t.text)
					.join('');
				const body = written(next(close + 1), true);
				text += `function(${names}) return ${body.text} end`;
				at = body.at;
				before = { kind: 'name', text: 'end' };
				continue;
			}
			if (OPENS.has(token.text)) depth++;
			if (CLOSES.has(token.text)) depth--;
			if (BLOCKS.has(token.text)) blocks++;
			if (token.text === 'end') blocks--;
			if (token.text === '!=') text += '~=';
			else if (token.kind === 'name' && WHOLE.test(token.text)) text += asFraction(token.text);
			else text += token.text;
			if (!isGap(token)) before = token;
			at++;
		}
		return { text, at };
	};
	return written(0, false).text;
}

/** A script's text as coloured lines (CodeLines). Lua's strings and comments may run over lines. */
import { tokens } from '#lib/core/tabletop-simulator/scripts/dialect.ts';
import type { CodePiece } from '#lib/ui/primitives/CodeLines.svelte';

const WORDS = new Set([
	...['and', 'break', 'do', 'else', 'elseif', 'end', 'for', 'function', 'goto', 'if', 'in'],
	...['local', 'not', 'or', 'repeat', 'return', 'then', 'until', 'while']
]);
const LITERALS = new Set(['true', 'false', 'nil', 'self']);

export function luaLines(code: string): CodePiece[][] {
	const lines: CodePiece[][] = [[]];
	const all = tokens(code);
	const kindOf = (i: number): CodePiece['kind'] => {
		const { text, kind } = all[i];
		if (text.startsWith('--')) return 'note';
		if (kind === 'quiet') return 'string';
		if (kind !== 'name') return undefined;
		if (WORDS.has(text)) return 'key';
		if (LITERALS.has(text) || /^[\d.]/.test(text)) return 'number';
		return all[i + 1]?.text === '(' ? 'literal' : undefined;
	};
	all.forEach(({ text }, i) => {
		const kind = kindOf(i);
		text.split('\n').forEach((part, row) => {
			if (row) lines.push([]);
			if (!part) return;
			const line = lines.at(-1)!;
			const last = line.at(-1);
			// Fewer pieces to draw: a script can be thousands of lines.
			if (last && last.kind === kind) last.text += part;
			else line.push(kind ? { text: part, kind } : { text: part });
		});
	});
	return lines;
}

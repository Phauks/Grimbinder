/** The letters pdf.js calls its picture readers' functions by, and putting them in our own. */

export interface Letters {
	/** What a reader calls in pdf.js. */
	imports: Record<string, string>;
	/** What pdf.js calls in a reader. */
	exports: Record<string, string>;
}

/** Read from pdf.js's worker, for its reader in `external/<name>`. */
export function lettersOf(worker: string, name: string): Letters {
	const from = worker.indexOf(`./external/${name}/${name}.js`);
	if (from < 0) throw new Error(`pdf.js has no ${name}`);
	const code = worker.slice(from, worker.indexOf('harmony default export', from));
	const imports = /wasmImports = \{([^}]*)\}/.exec(code)?.[1] ?? '';
	const starts = /wasmExports\["(\w+)"\]\(\)/.exec(code)?.[1];
	const memory = /wasmMemory = wasmExports\["(\w+)"\]/.exec(code)?.[1];
	if (!imports || !starts || !memory)
		throw new Error(`pdf.js's ${name} is written another way now`);
	return {
		imports: Object.fromEntries(
			[...imports.matchAll(/(\w+): (\w+)/g)].map(([, letter, its]) => [its, letter])
		),
		exports: {
			memory,
			start: starts,
			...Object.fromEntries(
				[...code.matchAll(/Module\["(\w+)"\] = wasmExports\["(\w+)"\]/g)].map(([, its, letter]) => [
					its,
					letter
				])
			)
		}
	};
}

const IMPORTS = 2;
const EXPORTS = 7;

/** The same WebAssembly, with its imports and exports called by those letters. */
export function renamed(wasm: Uint8Array, { imports, exports }: Letters): Uint8Array {
	let at = 8;
	const number = () => {
		let all = 0;
		for (let shift = 0; ; shift += 7) {
			const byte = wasm[at++];
			all += (byte & 127) * 2 ** shift;
			if (byte < 128) return all;
		}
	};
	const name = () => {
		const size = number();
		return new TextDecoder().decode(wasm.subarray(at, (at += size)));
	};
	const numbered = (value: number): number[] =>
		value < 128 ? [value] : [(value & 127) | 128, ...numbered(Math.floor(value / 128))];
	const named = (text: string) => [...numbered(text.length), ...new TextEncoder().encode(text)];
	const letter = (of: Record<string, string>, its: string) => {
		if (!of[its]) throw new Error(`pdf.js has no letter for ${its}`);
		return of[its];
	};

	const out: Uint8Array[] = [wasm.subarray(0, 8)];
	while (at < wasm.length) {
		const from = at;
		const section = wasm[at++];
		const size = number();
		const end = at + size;
		if (section !== IMPORTS && section !== EXPORTS) {
			out.push(wasm.subarray(from, (at = end)));
			continue;
		}
		const body: number[] = [];
		const count = number();
		let kept = 0;
		for (let each = 0; each < count; each++) {
			const its = name();
			if (section === IMPORTS) {
				body.push(...named('a'), ...named(letter(imports, name())));
				if (wasm[at] !== 0) throw new Error(`${its} isn't a function`);
			}
			const start = at++;
			number();
			if (section === EXPORTS) {
				// The linker's own marks, which pdf.js never reads.
				if (its.startsWith('__')) continue;
				body.push(...named(letter(exports, its)));
			}
			kept++;
			body.push(...wasm.subarray(start, at));
		}
		const all = [...numbered(kept), ...body];
		out.push(Uint8Array.from([section, ...numbered(all.length), ...all]));
	}
	return Buffer.concat(out);
}

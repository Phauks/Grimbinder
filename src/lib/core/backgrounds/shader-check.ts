/**
 * Reads a shader someone wrote for a background (M201; Trevor, 2026-12-25, "Layers, plus shaders
 * you write") before any of it reaches a graphics card. It is a small part of GLSL: functions that
 * work out a colour from a place and a time.
 *
 * Nothing of the text itself is ever compiled. It is read into words, each one checked against
 * the lists below, and written out again: a word that isn't on a list gets a name of its own
 * (`a_`), so a shader can't name anything of the page's, the app's or the graphics card's. Every
 * loop has its count written in it, and the work for one dot is added up, loops and calls
 * multiplied out, and refused over a limit. That keeps one from running for ever; how long a
 * device takes over what is left is watched where it is drawn (shader-guard.svelte.ts).
 */
export const MAX_SHADER_CHARS = 8000;
/** The most work for one dot, in sums; a background's shaders share it (layers.ts). */
export const MAX_SHADER_WORK = 6000;
const MAX_DEPTH = 24;
const MAX_LOOP = 256;

export interface ShaderPassed {
	ok: true;
	/** Sums for one dot. */
	work: number;
	/** What is compiled, line for line as it was written. */
	glsl: string;
}
export interface ShaderRefused {
	ok: false;
	/** Counted from 1. */
	line: number;
	problem: string;
}
export type ShaderCheck = ShaderPassed | ShaderRefused;

interface Token {
	t: string;
	line: number;
}

const TYPES = new Set(
	'void float int bool vec2 vec3 vec4 ivec2 ivec3 ivec4 mat2 mat3 mat4'.split(' ')
);
const WORDS = new Set('if else for return break continue const true false'.split(' '));
/** Parts of GLSL left out, named so whoever writes one is told, rather than "undeclared". */
const LEFT_OUT = new Set(
	'while do switch goto discard struct uniform varying attribute in out inout precision highp mediump lowp layout main'.split(
		' '
	)
);
/** What each thing there is to call costs, in sums. `fbm` is counted by its detail. */
const CALLS: ReadonlyMap<string, number> = new Map([
	...'abs sign floor ceil fract min max clamp step dot radians degrees'
		.split(' ')
		.map((name) => [name, 1] as const),
	...'mod mix sqrt inversesqrt cross'.split(' ').map((name) => [name, 2] as const),
	...'length distance normalize exp log exp2 log2 sin cos reflect'
		.split(' ')
		.map((name) => [name, 4] as const),
	...'tan pow smoothstep asin acos atan refract hash'.split(' ').map((name) => [name, 8] as const),
	['snoise', 70],
	['fbm', 80]
]);

/** What a shader may call, for whoever writes one and the colours in the editor. */
export const SHADER_CALLS: ReadonlySet<string> = new Set(CALLS.keys());
export const SHADER_TYPES: ReadonlySet<string> = TYPES;
export const SHADER_WORDS: ReadonlySet<string> = WORDS;

/** Whether a setting can have this name: not one of the shader's own words. */
export const isSettingName = (name: string): boolean =>
	/^[A-Za-z][A-Za-z0-9]{0,23}$/.test(name) &&
	!TYPES.has(name) &&
	!WORDS.has(name) &&
	!LEFT_OUT.has(name) &&
	!CALLS.has(name) &&
	name !== 'draw';

/** The name a word of the shader's own has once it is written out. */
export const shaderName = (name: string): string => `a_${name}`;

class Refused extends Error {
	constructor(
		readonly line: number,
		problem: string
	) {
		super(problem);
	}
}

const isName = (t: string | undefined): t is string => !!t && /^[A-Za-z]/.test(t);
/** A count as a loop writes it: never `010`, which GLSL reads as eight. */
const isCount = (t: string | undefined): t is string => !!t && /^(0|[1-9]\d{0,5})$/.test(t);
const isAssign = (t: string | undefined): boolean => !!t && /^([-+*/]?=|\+\+|--)$/.test(t);

const TOKEN =
	/(\n)|[ \t\r]+|([A-Za-z_]\w*)|((?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)[fF]?(?!\w)|(\+\+|--|[-+*/<>=!]=|&&|\|\||[-+*/<>=!?:;,.(){}])|([\s\S])/g;

function read(source: string): Token[] {
	const plain = source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (note) =>
		note.replace(/[^\n]/g, ' ')
	);
	const out: Token[] = [];
	let line = 1;
	for (const m of plain.matchAll(TOKEN)) {
		if (m[1]) line++;
		if (m[5] === '[')
			throw new Refused(line, 'Lists can’t be used. For part of a colour or place, write .x or .r');
		if (m[5]) throw new Refused(line, `“${m[5]}” can’t be used here`);
		const t = m[2] ?? m[3] ?? m[4];
		if (t === undefined) continue;
		if (LEFT_OUT.has(t)) throw new Refused(line, `“${t}” can’t be used in a background`);
		if (t.startsWith('_') || t.includes('__'))
			throw new Refused(line, `“${t}” can’t start with _ or have two together`);
		out.push({ t, line });
	}
	return out;
}

class Reader {
	readonly #k: readonly Token[];
	/** The functions read so far, with what each costs to call. */
	readonly #known = new Map<string, number>();
	readonly #settings: ReadonlySet<string>;
	/** What a sum costs: many times more between grids of numbers. */
	readonly #sum: number;

	constructor(tokens: readonly Token[], settings: readonly string[]) {
		this.#k = tokens;
		this.#settings = new Set(settings);
		const uses = (type: string) => tokens.some(({ t }) => t === type);
		this.#sum = uses('mat4') ? 16 : uses('mat3') ? 9 : uses('mat2') ? 4 : 1;
		this.#balanced();
	}

	/** Every bracket closed by its own kind, and none too deep for a graphics card to read. */
	#balanced(): void {
		const open: Token[] = [];
		for (const token of this.#k) {
			if (token.t === '(' || token.t === '{') open.push(token);
			if (open.length > MAX_DEPTH) throw new Refused(token.line, 'Too many brackets in brackets');
			if (token.t !== ')' && token.t !== '}') continue;
			const was = open.pop();
			if (was?.t !== (token.t === ')' ? '(' : '{'))
				throw new Refused(token.line, `“${token.t}” closes nothing`);
		}
		const left = open.at(-1);
		if (left) throw new Refused(left.line, `“${left.t}” is never closed`);
	}

	/** Where the bracket at `from` closes. */
	#close(from: number): number {
		let depth = 0;
		for (let i = from; i < this.#k.length; i++) {
			const { t } = this.#k[i];
			if (t === '(' || t === '{') depth++;
			else if ((t === ')' || t === '}') && --depth === 0) return i;
		}
		throw new Refused(this.#k[from]?.line ?? 1, 'A bracket is missing');
	}

	/** A loop at `i`: how many times it goes round, and where its body is. */
	#loop(i: number): { times: number; from: number; to: number } {
		const { line } = this.#k[i];
		if (this.#k[i + 1]?.t !== '(') throw new Refused(line, 'A loop needs ( ) after “for”');
		const end = this.#close(i + 1);
		const [type, name, eq, first, semi, again, less, last, semi2, ...step] = this.#k
			.slice(i + 2, end)
			.map((token) => token.t);
		const steps = [`${name} ++`, `++ ${name}`].includes(step.join(' '));
		if (
			![type === 'int', isName(name), eq === '=', semi === ';', again === name].every(Boolean) ||
			![less === '<' || less === '<=', semi2 === ';', steps].every(Boolean) ||
			!isCount(first) ||
			!isCount(last)
		)
			throw new Refused(
				line,
				'A loop must read like for (int i = 0; i < 8; i++), with its count written as a number'
			);
		if (this.#k[end + 1]?.t !== '{') throw new Refused(line, 'A loop needs { } round what it does');
		const to = this.#close(end + 1);
		for (let j = end + 1; j < to; j++) {
			const [before, here, after] = [this.#k[j - 1].t, this.#k[j], this.#k[j + 1]?.t];
			if (here.t === name && before !== '.' && (isAssign(after) || /^(\+\+|--)$/.test(before)))
				throw new Refused(here.line, `A loop can’t change its own count, “${name}”`);
		}
		const times = Math.max(0, Number(last) - Number(first) + (less === '<=' ? 1 : 0));
		if (times > MAX_LOOP) throw new Refused(line, `A loop can go round ${MAX_LOOP} times at most`);
		return { times, from: end + 1, to };
	}

	/** What calling the name at `i` costs. */
	#call(i: number): number {
		const { t, line } = this.#k[i];
		const own = this.#known.get(t);
		if (own !== undefined) return own + 2;
		const cost = CALLS.get(t);
		if (cost === undefined) throw new Refused(line, `There’s no “${t}” to call`);
		if (t !== 'fbm') return cost;
		const end = this.#close(i + 1);
		const detail = this.#k[end - 1].t;
		if (this.#k[end - 2].t !== ',' || !/^[1-6]$/.test(detail))
			throw new Refused(line, 'fbm needs its detail as a number from 1 to 6, as in fbm(q, 4)');
		return cost * Number(detail);
	}

	/** The work in the words from `from` up to `to`. */
	#work(from: number, to: number): number {
		let sum = 0;
		for (let i = from; i < to; i++) {
			const { t, line } = this.#k[i];
			const [before, after] = [this.#k[i - 1]?.t, this.#k[i + 1]?.t];
			// (i) = 0 would change a loop's count without naming it beside the =.
			if (isAssign(t) && (before === ')' || (/^(\+\+|--)$/.test(t) && after === '(')))
				throw new Refused(line, `“${t}” needs a name beside it, not ( )`);
			if (t === 'for') {
				const loop = this.#loop(i);
				sum += loop.times * (this.#work(loop.from, loop.to) + 2);
				i = loop.to;
			} else if (after === '(' && isName(t) && !WORDS.has(t) && !TYPES.has(t)) sum += this.#call(i);
			else if (/^[-+*/]/.test(t)) sum += this.#sum;
			else if (/^[<>=!&|?]/.test(t) || TYPES.has(t)) sum += 1;
		}
		return sum;
	}

	/** A function at `i`: kept with what it costs. Gives where it ends. */
	#function(i: number): number {
		const { t, line } = this.#k[i];
		const name = this.#k[i + 1]?.t;
		if (!TYPES.has(t) || !isName(name) || this.#k[i + 2]?.t !== '(')
			throw new Refused(line, `Only const lines and functions can stand here, not “${t}”`);
		const taken = CALLS.has(name) || TYPES.has(name) || WORDS.has(name);
		if (taken || this.#known.has(name) || this.#settings.has(name))
			throw new Refused(line, `“${name}” is already taken`);
		const body = this.#close(i + 2) + 1;
		if (this.#k[body]?.t !== '{') throw new Refused(line, `“${name}” has no { } after it`);
		const end = this.#close(body);
		const work = this.#work(i + 2, end);
		// Each function, not only the ones draw calls: a card may work through them all to compile.
		if (work > MAX_SHADER_WORK)
			throw new Refused(
				line,
				`“${name}” does ${Math.ceil((work / MAX_SHADER_WORK) * 100)}% of the work allowed for each dot. Try fewer rounds in a loop, or less detail`
			);
		this.#known.set(name, work);
		return end + 1;
	}

	#const(i: number): number {
		const end = this.#k.findIndex((token, j) => j > i && token.t === ';');
		if (end < 0) throw new Refused(this.#k[i].line, 'This line has no “;”');
		this.#work(i, end);
		return end + 1;
	}

	/** Reads it all, and gives the work `draw` does. */
	all(): number {
		for (let i = 0; i < this.#k.length;)
			i = this.#k[i].t === 'const' ? this.#const(i) : this.#function(i);
		const work = this.#known.get('draw');
		if (work === undefined) throw new Refused(1, 'It needs vec4 draw(vec2 p, float t)');
		return work;
	}

	/** The words written out again, each on its own line of the text, with the shader's own renamed. */
	glsl(): string {
		let line = 1;
		let out = '';
		for (const [i, { t, line: at }] of this.#k.entries()) {
			out += '\n'.repeat(at - line) + (at > line ? '' : ' ');
			line = at;
			const own =
				isName(t) &&
				this.#k[i - 1]?.t !== '.' &&
				!TYPES.has(t) &&
				!WORDS.has(t) &&
				!(CALLS.has(t) && this.#k[i + 1]?.t === '(');
			out += own ? shaderName(t) : t;
		}
		return out;
	}
}

/** Checks a shader and writes out what may be compiled. `settings`: the names of its settings. */
export function checkShader(source: string, settings: readonly string[] = []): ShaderCheck {
	try {
		if (source.length > MAX_SHADER_CHARS)
			throw new Refused(1, `It’s longer than ${MAX_SHADER_CHARS} characters`);
		const reader = new Reader(read(source), settings);
		return { ok: true, work: reader.all(), glsl: reader.glsl() };
	} catch (e) {
		if (e instanceof Refused) return { ok: false, line: e.line, problem: e.message };
		throw e;
	}
}

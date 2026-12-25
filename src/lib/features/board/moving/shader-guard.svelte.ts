/**
 * Which shaders people wrote this device draws (M201). The check on their code
 * (core/backgrounds/shader-check.ts) limits how much one does, but no check can promise that a
 * device copes, so:
 *
 * - one that takes the graphics card or the app down is remembered and left out from then on.
 *   Its mark is written before it is first drawn and taken away once it has drawn for a moment,
 *   so a mark still there when the app next starts means it never got that far;
 * - the Shaders setting leaves them all out, and turning it back on tries every one again.
 */
import { SvelteSet } from 'svelte/reactivity';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:shaders-stopped:v1';
/** How long one draws before it is trusted. */
const TRIAL = 1500;
/** How long after it starts a lost graphics card is put down to it. */
const BLAMED = 10_000;
const MOST_KEPT = 50;

/** A short name for a shader's code. */
export function codeName(code: string): string {
	let a = 0x811c9dc5;
	let b = 0x1000193;
	for (let i = 0; i < code.length; i++) {
		a = Math.imul(a ^ code.charCodeAt(i), 0x01000193);
		b = Math.imul(b ^ code.charCodeAt(i), 0x5bd1e995);
	}
	return `${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
}

const textList = (raw: unknown): string[] =>
	Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [];

export class ShaderGuard {
	readonly #stopped = new SvelteSet<string>();
	// Nothing on screen reads these two, so they needn't be Svelte's own kinds.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	readonly #trying = new Set<string>();
	/** When each one showing started. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	readonly #showing = new Map<string, number>();

	constructor() {
		const kept = (readStored(KEY) ?? {}) as { stopped?: unknown; trying?: unknown };
		for (const name of [...textList(kept.stopped), ...textList(kept.trying)])
			this.#stopped.add(name);
		if (textList(kept.trying).length) this.#keep();
		// Closed in the middle of a trial by whoever is using it, not by the shader.
		globalThis.addEventListener?.('pagehide', () => {
			this.#trying.clear();
			this.#keep();
		});
	}

	#keep(): void {
		writeStored(KEY, {
			stopped: [...this.#stopped].slice(-MOST_KEPT),
			trying: [...this.#trying]
		});
	}

	/** Whether it once stopped this device from drawing. */
	stopped(code: string): boolean {
		return this.#stopped.has(codeName(code));
	}

	/** Whether it is drawn here. `own`: on the builder, which the Shaders setting leaves alone. */
	draws(code: string, own = false): boolean {
		return (own || preferences.current.shaders) && !this.stopped(code);
	}

	/** Called before it is first drawn; the answer is called when it no longer is. */
	start(code: string): () => void {
		const name = codeName(code);
		this.#showing.set(name, Date.now());
		this.#trying.add(name);
		this.#keep();
		const passed = () => {
			if (this.#trying.delete(name)) this.#keep();
		};
		const timer = setTimeout(passed, TRIAL);
		return () => {
			clearTimeout(timer);
			this.#showing.delete(name);
			passed();
		};
	}

	/** The graphics card gave up on what it was drawing. */
	lost(): void {
		// A device also takes it back from an app nobody is looking at.
		if (document.hidden) return;
		for (const [name, since] of this.#showing)
			if (Date.now() - since < BLAMED) this.#stopped.add(name);
		this.#keep();
	}

	/** Every one may be drawn again. */
	retry(): void {
		this.#stopped.clear();
		this.#keep();
	}
}

export const shaderGuard = new ShaderGuard();

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Plugin } from 'vite';

/**
 * Gives each screen only the wording it shows. All of it, 74 KB, was in every screen's first
 * download (2026-12-22), so each feature's words made every screen slower to open.
 *
 * In the built app, each module brings the English messages it names: `t('day.vote')` by its key,
 * `` t(`day.vote.${kind}`) `` every key with that start. The words arrive with the code that shows
 * them, whether that is a screen or a dialog loaded when it opens. Nothing in the source changes:
 * dev and tests have all the wording at once (`src/lib/i18n/english-at-start.ts`, which this
 * empties in the build), and a key no module names loads the rest (`locale.svelte.ts`).
 */

const MESSAGES = 'src/lib/i18n/messages/en';
const AT_START = '/src/lib/i18n/english-at-start.ts';
const WORDS = 'virtual:wording/';
/** After the module's path, so no other plugin takes its words for a Svelte component. */
const END = '.words.js';
/** Words most modules use, which every screen has from the start instead of each bringing them. */
const SHARED = 'common';
/**
 * A string's text, or a template's up to its first value. At least one letter of the key after its
 * area, so `setup.${part}`, a path in a mode file, doesn't bring every word of setup.
 */
const LITERAL = /(["'`])([a-z][\w-]*\.[\w-][\w.-]*)(\1|\$\{)/gi;

export type Wording = Readonly<Record<string, unknown>>;

/** Every English message, from its area's file. */
export async function readWording(root: string): Promise<Wording> {
	const all: Record<string, unknown> = {};
	const dir = path.resolve(root, MESSAGES);
	for (const file of fs.readdirSync(dir).filter((name) => name.endsWith('.ts'))) {
		const area = (await import(pathToFileURL(path.join(dir, file)).href)) as object;
		for (const messages of Object.values(area) as object[]) Object.assign(all, messages);
	}
	return all;
}

/** The messages `code` names, by key or by the fixed start of a template, but the shared ones. */
export function wordingNamed(code: string, all: Wording): Wording {
	const named = new Set<string>();
	for (const [, , text, end] of code.matchAll(LITERAL)) {
		if (end !== '${') {
			if (Object.hasOwn(all, text)) named.add(text);
		} else for (const key of Object.keys(all)) if (key.startsWith(text)) named.add(key);
	}
	return Object.fromEntries(
		[...named]
			.filter((key) => !key.startsWith(`${SHARED}.`))
			.sort()
			.map((key) => [key, all[key]])
	);
}

export function wordingByModule(): Plugin {
	let root = '';
	let client = false;
	let all: Wording = {};
	const byModule = new Map<string, Wording>();
	return {
		name: 'grim-games-wording-by-module',
		apply: 'build',
		// After Svelte and TypeScript are compiled, so every module is plain JavaScript.
		enforce: 'post',
		async configResolved(config) {
			root = config.root;
			client = !config.build.ssr;
			all = await readWording(root);
		},
		resolveId: (id) => (id.startsWith(WORDS) ? `\0${id}` : null),
		load(id) {
			const atStart = client && id.endsWith(AT_START);
			if (!atStart && !id.startsWith(`\0${WORDS}`)) return null;
			const words = atStart
				? Object.fromEntries(Object.entries(all).filter(([key]) => key.startsWith(`${SHARED}.`)))
				: byModule.get(id.slice(WORDS.length + 1, -END.length));
			const english = JSON.stringify(path.resolve(root, 'src/lib/i18n/english.ts'));
			return {
				code: `import { addEnglish } from ${english};\naddEnglish(${JSON.stringify(words)});`,
				moduleSideEffects: true
			};
		},
		transform(code, id) {
			// `?` marks a part of a file, such as a component's styles.
			if (!client || id.includes('?')) return null;
			const file = path.relative(root, id);
			if (!file.startsWith('src/') || file.startsWith('src/lib/i18n/')) return null;
			const words = wordingNamed(code, all);
			if (Object.keys(words).length === 0) return null;
			byModule.set(file, words);
			// At the end, which moves no line of the source map; imports run first wherever they are.
			return { code: `${code}\nimport ${JSON.stringify(WORDS + file + END)};`, map: null };
		}
	};
}

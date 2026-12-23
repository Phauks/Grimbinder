import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

/**
 * Leaves the File guide's texts to the screens that show them. What each setting of a game file
 * means (`about('…', spec)`, core/data/field-spec.ts) sits beside its spec, and every screen reads
 * game files by those specs, so each new kind of game made every screen slower to open (6 KB of
 * Brotli by 2026-12-23).
 *
 * In the built app `about` gets a short key in place of its text, and the texts by key arrive with
 * the guide (`src/lib/core/data/guide-texts.ts`). Nothing in the source changes: dev, tests and
 * the Worker have each text in its spec. A text with a value in it (`${…}`) stays where it is.
 */

const TEXTS = '/src/lib/core/data/guide-texts.ts';
/** Where the texts go in it. */
const EMPTY = '= {};';
const CORE = 'src/lib/core';
/** `about(` and the text written out after it. */
const ABOUT = /(\babout\(\s*)('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`$\\]|\\.)*`)(?=\s*,)/g;
const KEY_LENGTH = 5;

const keyOf = (text: string) =>
	createHash('sha256').update(text).digest('base64url').slice(0, KEY_LENGTH);

/** `code` with a key for each text it gives `about`, and the texts by key, as written. */
export function guideTextsIn(code: string): { code: string; texts: Map<string, string> } {
	const texts = new Map<string, string>();
	return {
		code: code.replace(ABOUT, (_, start: string, text: string) => {
			texts.set(keyOf(text), text);
			return `${start}'${keyOf(text)}'`;
		}),
		texts
	};
}

/** Every text core gives `about`. Two that would share a key stop the build. */
export function readGuideTexts(root: string): Map<string, string> {
	const all = new Map<string, string>();
	const core = path.resolve(root, CORE);
	for (const file of fs.readdirSync(core, { recursive: true, encoding: 'utf8' })) {
		if (!file.endsWith('.ts') || file.endsWith('.test.ts')) continue;
		for (const [key, text] of guideTextsIn(fs.readFileSync(path.join(core, file), 'utf8')).texts) {
			if ((all.get(key) ?? text) !== text) throw new Error(`Two guide texts share ${key}`);
			all.set(key, text);
		}
	}
	return all;
}

export function guideTexts(): Plugin {
	let root = '';
	let client = false;
	return {
		name: 'grim-games-guide-texts',
		apply: 'build',
		// Before TypeScript is compiled, so each text is still as the source writes it.
		enforce: 'pre',
		configResolved(config) {
			root = config.root;
			client = !config.build.ssr;
		},
		transform(code, id) {
			if (!client || !path.relative(root, id).startsWith(CORE)) return null;
			if (id.endsWith(TEXTS)) {
				if (!code.includes(EMPTY)) throw new Error(`${TEXTS} has no ${EMPTY} to fill`);
				const entries = [...readGuideTexts(root)].map(([key, text]) => `'${key}': ${text}`);
				return { code: code.replace(EMPTY, () => `= {${entries.join(',')}};`), map: null };
			}
			const { code: short, texts } = guideTextsIn(code);
			// Each text is on the lines it was, which moves no line of the source map.
			return texts.size ? { code: short, map: null } : null;
		}
	};
}

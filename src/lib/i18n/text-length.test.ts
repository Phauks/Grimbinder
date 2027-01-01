import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { en } from '#lib/i18n/messages/en.ts';
import { findHardcodedText } from '#lib/i18n/hardcoded.test-support.ts';
import {
	findCodeTexts,
	findSlotTexts,
	isLong,
	SETTING_LINE,
	sentenceCount,
	wordCount
} from '#lib/i18n/text-length.test-support.ts';
import {
	LONG_IN_FILES_TODO,
	LONG_IN_SLOTS_TODO,
	LONG_MESSAGES_TODO
} from '#lib/i18n/text-length-todo.test-support.ts';
import { ASSIST_LABELS } from '#lib/ui/assistance.ts';

/**
 * Text people see is short (Trevor, 2026-12-26: "It is long winded when it doesn't need to
 * be"). When this fails, first ask whether the text is needed at all; then shorten it. The
 * TODO lists hold what was long before, and only shrink.
 */
const ROOT = path.resolve(import.meta.dirname, '../../..');

/** People agree to these word for word, or the law a Workshop file's reader or a licence needs them whole. */
const KEPT = [
	/^join-rules\.text\./,
	/^show\.fairPlay\./,
	/^forum\.rules\.text$/,
	/^(?:moderator|admin)\.rules\.text$/,
	/^account\.adult\./,
	/^voice\.record\./,
	/^join-rules\.recorded$/,
	/^pictures\.childAbuseLine$/,
	/^stream\.(?:agree|ask)\./,
	/^shell\.androidCredit\.by$/
];
const KEPT_FILES = [
	/^src\/routes\/(?:privacy|terms|security-and-rules)\//,
	// What the AI Helper is told, which nobody reads in the app.
	/^src\/lib\/core\/helper\//,
	// Evil info's three steps, each shown beside its own cards (EvilInfoCards.svelte).
	/^src\/lib\/core\/rules\/night\/team-info\.ts$/
];

/** Reference for people who write a file or a test by hand: each field's note is whole on its own. */
const REFERENCE =
	/^src\/lib\/core\/(?:modes|item-tests|workshop\/file-guide|data\/parts|data\/ruleset)\//;

const messages = Object.entries(en).map(([key, message]) => ({
	key,
	texts: typeof message === 'string' ? [message] : Object.values(message as object)
}));
const files = (...patterns: string[]) =>
	globSync(patterns, { cwd: ROOT }).map((file) => file.split(path.sep).join('/'));
const read = (file: string) => readFileSync(path.join(ROOT, file), 'utf8');

describe('counting', () => {
	it('counts words and sentences, not symbols', () => {
		expect(wordCount('Small tokens: + extra ability, ? believes {name}.')).toBe(6);
		expect(sentenceCount('Couldn’t save. Check your connection.')).toBe(2);
	});

	it('finds the messages under a setting, whole or by their start', () => {
		const source = `<SettingToggle label={t('a.b')} description={on ? t('a.help') : undefined} />
<ConfirmDialog description={t(\`a.ask.\${kind}\`)} /><Dialog description={t('a.other')} />`;
		expect(findSlotTexts(source)).toEqual([
			{ key: 'a.help', limit: 10 },
			{ key: 'a.ask.', limit: 20 }
		]);
	});

	it('finds sentences in code, not ids', () => {
		expect(findCodeTexts(`// 'Not this.'\nfail('Send a new code.', 'not-found');`)).toEqual([
			'Send a new code.'
		]);
	});
});

describe('text length', () => {
	it('keeps a line under a setting or in a confirmation short', () => {
		const long = new Set<string>();
		for (const file of files('src/**/*.svelte'))
			for (const { key: slot, limit } of findSlotTexts(read(file)))
				for (const { key, texts } of messages) {
					if (KEPT.some((kept) => kept.test(key))) continue;
					if (key !== slot && !(slot.endsWith('.') && key.startsWith(slot))) continue;
					if (texts.some((text) => wordCount(text) > limit)) long.add(key);
				}
		expect([...long].sort()).toEqual([...LONG_IN_SLOTS_TODO]);
	}, 60_000);

	it('keeps the Storyteller help lines short', () => {
		const long = Object.values(ASSIST_LABELS)
			.map(({ description = '' }) => description)
			.filter((text) => wordCount(text) > SETTING_LINE);
		expect(long).toEqual([]);
	});

	it('keeps every other message short', () => {
		const long = messages
			.filter(({ key }) => !KEPT.some((kept) => kept.test(key)))
			.filter(({ key, texts }) => texts.some((text) => isLong(text, key)))
			.map(({ key }) => key);
		expect(long.sort()).toEqual([...LONG_MESSAGES_TODO]);
	});

	it('keeps text written outside the messages short', () => {
		const long: Record<string, number> = {};
		for (const file of files('src/**/*.{ts,svelte}', 'worker/**/*.ts').sort()) {
			if (/\.test\.ts$|test-support|\/i18n\//.test(file)) continue;
			if (KEPT_FILES.some((kept) => kept.test(file))) continue;
			const source = read(file);
			const texts = file.endsWith('.svelte')
				? findHardcodedText(source).map(({ text }) => text)
				: findCodeTexts(source);
			const count = texts.filter((text) =>
				isLong(text, REFERENCE.test(file) ? 'reference' : '')
			).length;
			if (count) long[file] = count;
		}
		expect(long).toEqual(LONG_IN_FILES_TODO);
	}, 60_000);
});

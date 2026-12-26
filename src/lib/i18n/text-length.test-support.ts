import { parse } from 'svelte/compiler';

/**
 * How long text people see may be, by where it shows (Trevor, 2026-12-26, "A: One short line,
 * only where needed"), and how the check (text-length.test.ts) finds it.
 */

/** A line under a setting or a switch, and only when its name isn't enough. */
export const SETTING_LINE = 10;
/** What a confirmation says under its question. */
export const CONFIRM_LINE = 20;
/** Everything else, in at most `MOST_SENTENCES`. */
export const ANY_TEXT = 20;
export const MOST_SENTENCES = 2;
/**
 * An FAQ answer, a notice of a decision about someone's account, or a field's note in the file
 * guides and tests (`reference`): people came to read it.
 */
export const ANSWER_TEXT = 30;
const ANSWERS = [
	/^faq\..+\.answer$/,
	/^account\.notice\./,
	/^act\.what\./,
	/^obs\./,
	/^reference$/
];

/** The words of a text. A symbol on its own is none, a `{value}` is one. */
export const wordCount = (text: string): number =>
	text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;

export const sentenceCount = (text: string): number =>
	text.split(/(?<=\S)[.!?]\s+/).filter((part) => /\p{L}/u.test(part)).length;

/** A few words can be three sentences ("You were caught. What is the word? One try."). */
export const isLong = (text: string, key = ''): boolean => {
	const answer = ANSWERS.some((kind) => kind.test(key));
	return (
		wordCount(text) > (answer ? ANSWER_TEXT : ANY_TEXT) ||
		(sentenceCount(text) > MOST_SENTENCES && !answer && wordCount(text) > SETTING_LINE + 2)
	);
};

/** The limit on each component's `description`. */
const SLOTS: Record<string, number> = {
	SettingRow: SETTING_LINE,
	SettingToggle: SETTING_LINE,
	SettingSelect: SETTING_LINE,
	SettingSlider: SETTING_LINE,
	SettingChoice: SETTING_LINE,
	Toggle: SETTING_LINE,
	ConfirmDialog: CONFIRM_LINE
};

interface Node {
	type?: string;
	name?: string;
	start?: number;
	end?: number;
	attributes?: Node[];
	[key: string]: unknown;
}

export interface SlotText {
	/** A message key, or the start of one that ends in a value (`settings.callTownPush.`). */
	key: string;
	limit: number;
}

/** The messages a component's template puts under a setting, a switch or a confirmation. */
export function findSlotTexts(source: string): SlotText[] {
	const found: SlotText[] = [];
	const visit = (node: unknown): void => {
		if (Array.isArray(node)) return node.forEach(visit);
		if (!node || typeof node !== 'object') return;
		const n = node as Node;
		const limit = n.type === 'Component' && n.name ? SLOTS[n.name] : undefined;
		if (limit)
			for (const attribute of n.attributes ?? []) {
				if (attribute.type !== 'Attribute' || attribute.name !== 'description') continue;
				const code = source.slice(attribute.start, attribute.end);
				for (const [, key] of code.matchAll(/['`]([a-z][\w-]*\.[\w.-]+)/g))
					found.push({ key: key!, limit });
			}
		for (const [key, child] of Object.entries(n)) if (key !== 'metadata') visit(child);
	};
	visit((parse(source, { modern: true }) as unknown as { fragment: Node }).fragment);
	return found;
}

/** The sentences written straight into TypeScript, such as a server's error: capital first. */
export function findCodeTexts(source: string): string[] {
	const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
	return [...code.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)]
		.map((match) => match[1] ?? match[2] ?? match[3] ?? '')
		.filter((text) => /^[“‘]?\p{Lu}[\p{Ll}’']*[\s,]/u.test(text));
}

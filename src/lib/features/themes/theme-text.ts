/** What is wrong with a theme, in the words Settings uses for its colours. */
import type { ThemeRead } from '#lib/core/themes/theme-file.ts';
import type { ThemeClash } from '#lib/core/themes/theme-colors.ts';
import type { SemanticToken } from '#lib/core/themes/tokens.ts';
import type { PlainMessageKey } from '#lib/i18n/catalog.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import { COLOR_TOKENS } from '#lib/ui/themes/colors.ts';

/** A colour's name: Settings' own, or this feature's for one worked out from them. */
const colorName = (token: SemanticToken) => {
	const name = token.slice(2);
	const inSettings = (COLOR_TOKENS as readonly string[]).includes(token);
	return t((inSettings ? `settings.color.${name}` : `themes.color.${name}`) as PlainMessageKey);
};

const pairText = ({ text, background, ratio }: ThemeClash, name: typeof colorName) =>
	t('settings.colorContrastPair', {
		text: name(text),
		background: name(background),
		// Rounded down, so one just under never reads as enough.
		ratio: intl.number(Math.floor(ratio * 10) / 10, { maximumFractionDigits: 1 })
	});

/** One pair that can't be read: "Muted text on Background: 2.1:1, under 4.5:1". */
export const clashText = (clash: ThemeClash) => pairText(clash, colorName);

/** The book's own names for what a person sets there. */
const IN_BOOK: Partial<Record<SemanticToken, PlainMessageKey>> = {
	'--on-surface': 'settings.theme.bookInk',
	'--surface': 'settings.theme.bookPage',
	'--heading': 'settings.theme.bookHeading'
};
/** The same of the book's page: "Ink on Page: 2.1:1, under 4.5:1". */
export const bookClashText = (clash: ThemeClash) =>
	pairText(clash, (token) => (IN_BOOK[token] ? t(IN_BOOK[token]) : colorName(token)));

/** Why a file isn't a theme, a line for each thing to fix. */
export const themeProblem = (read: Extract<ThemeRead, { ok: false }>): string[] => [
	t(`themes.problem.${read.problem}`, { where: read.where ?? '' }),
	...(read.clashes ?? []).map(clashText)
];

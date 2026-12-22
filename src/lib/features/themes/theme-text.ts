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

/** One pair that can't be read: "Muted text on Background: 2.1:1, under 4.5:1". */
export const clashText = ({ text, background, ratio }: ThemeClash) =>
	t('settings.colorContrastPair', {
		text: colorName(text),
		background: colorName(background),
		// Rounded down, so one just under never reads as enough.
		ratio: intl.number(Math.floor(ratio * 10) / 10, { maximumFractionDigits: 1 })
	});

/** Why a file isn't a theme, a line for each thing to fix. */
export const themeProblem = (read: Extract<ThemeRead, { ok: false }>): string[] => [
	t(`themes.problem.${read.problem}`, { where: read.where ?? '' }),
	...(read.clashes ?? []).map(clashText)
];

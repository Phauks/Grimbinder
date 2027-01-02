/** What a printed game says beside its cards: its rules, and who made what (plan M258). */
import { APP_NAME, BRAND } from '#lib/core/brand.ts';
import type { GameFile } from '#lib/core/modes/types.ts';
import {
	gameNotes,
	tableCharacters,
	type TableWords
} from '#lib/core/tabletop-simulator/from-game.ts';
import { creditText } from '#lib/features/credits/credit-text.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { RulesBlock } from './PrintStage.svelte';

/** The titles round a game's own words, for its notebook and its printed rules. */
export const tableWords = (): TableWords => ({
	about: t('table-export.about'),
	players: t('table-export.players'),
	firstNight: t('table-export.firstNight'),
	otherNights: t('table-export.otherNights'),
	roles: t('table-export.roles'),
	playerCount: (count) => t('table-export.playerCount', { count })
});

/** Everyone the file names, its sources, then whose icons these are and where it was made. */
function creditLines(game: GameFile): string[] {
	const people = tableCharacters(game).flatMap(({ name, credit }) => {
		const made = [
			...(credit?.by ? [credit.by] : []),
			...(credit?.art ? [`${credit.art} (${t('credits.work.icon')})`] : []),
			...(credit?.people ?? []).map((one) => `${one.name} (${creditText(one, 'characters.')})`)
		];
		// eslint-disable-next-line grim/names-as-badges -- printed on paper, which has no badges
		return made.length ? [`${name}: ${made.join(', ')}`] : [];
	});
	return [
		...(game.authors?.length
			? [t('print-export.by', { names: game.authors.map(({ title }) => title).join(', ') })]
			: []),
		...people,
		...game.sources.map(({ title, url }) => `${title}: ${url}`),
		t('print-export.icons'),
		t('print-export.madeWith', { app: APP_NAME, site: BRAND.domain })
	];
}

export function rulesBlocks(game: GameFile): RulesBlock[] {
	const section = (heading: string, lines: readonly string[]): RulesBlock[] => [
		{ as: 'heading', text: heading },
		...lines.filter((line) => line.trim()).map((text) => ({ as: 'text' as const, text }))
	];
	return [
		{ as: 'title', text: game.name },
		...gameNotes(game, tableWords()).flatMap(({ title, body }) =>
			// A night order reads on in lines; one character a line would take pages.
			section(title, /^1\. /.test(body) ? [body.replaceAll('\n', ' · ')] : body.split('\n'))
		),
		...section(t('print-export.credits'), creditLines(game))
	];
}

/**
 * The cards How it plays' pages share, whichever game the app runs (`flow-pages.ts`): what the
 * host sets on the setup screen, and how a game ends.
 */
import { t } from '#lib/i18n/locale.svelte.ts';
import { wordSources } from '#lib/features/word-games/word-sources.svelte.ts';
import type { FlowStep } from '../FlowChart.svelte';
import type { FlowPage, SubStep } from '../flow-pages.ts';

/** Not set in the file, so its card goes nowhere. */
export const NOWHERE = '';

export const deviceStep = (): SubStep => ({
	id: 'device',
	path: NOWHERE,
	icon: 'publicTown',
	title: t('election-designer.page.device'),
	line: t('election-designer.page.deviceLine')
});

export const seatsStep = (path: string, { min, max }: { min: number; max: number }): SubStep => ({
	id: 'seats',
	path,
	icon: 'players',
	title: t('game-flow.seats'),
	rows: [
		{
			label: t('game-flow.players'),
			value: min === max ? String(min) : t('game-flow.playersRange', { min, max })
		}
	]
});

/** Choosing the words, from the list setup starts with; `writer` may write them instead. */
export function wordsStep(path: string, list: string | undefined, writer?: string): SubStep {
	const first = wordSources.wordLists.find(({ id }) => id === list);
	return {
		id: 'words',
		path,
		icon: 'glossary',
		title: t('round-pages.words'),
		line: writer ? t('round-pages.wordsOrWriter', { role: writer }) : t('round-pages.wordsLine'),
		...(first ? { rows: [{ label: t('round-pages.startsWith'), value: first.name }] } : {})
	};
}

export const clockStep = (path: string, title: string, clock: string): SubStep => ({
	id: 'clock',
	path,
	icon: 'timer',
	title,
	line: t('round-pages.anyLength'),
	rows: [{ label: t('round-pages.startsWith'), value: clock }]
});

const upper = (line: string) => line.charAt(0).toLocaleUpperCase() + line.slice(1);

/** The last page: each side's way to win, and `more` that decides it. */
export const overPage = (
	path: string,
	wins: readonly { id: string; name: string; line: string }[],
	more: readonly SubStep[] = []
): FlowPage => ({
	id: 'over',
	icon: 'alignment',
	title: t('modes.designer.over'),
	layout: 'list',
	steps: [
		...wins.map(({ id, name, line }): SubStep => ({
			id,
			path,
			icon: 'achievement',
			title: name,
			line: upper(line)
		})),
		...more
	]
});

/** Setting up, on the chart: its page's cards in a line. */
export const setUpStep = (page: FlowPage): FlowStep => ({
	part: 'setup',
	id: page.id,
	icon: page.icon,
	title: page.title,
	line: page.steps
		.map(({ title }, i) => (i ? title.charAt(0).toLocaleLowerCase() + title.slice(1) : title))
		.join(', ')
});

<script lang="ts">
	/** History's Stats tab as a player (Trevor, 2026-12-23): how often they won. */
	import { winRate } from '#lib/core/stats/index.ts';
	import type { PlayedGame } from '#lib/core/protocol/history/played-game.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import StatCards from '#lib/ui/layout/StatCards.svelte';
	import { ALL_GAMES, gameTeams } from './history-games.ts';
	import { decided, won } from './played-result.ts';

	interface Props {
		games: readonly PlayedGame[];
		/** The Game drop-down's choice. */
		game: string;
	}
	let { games, game }: Props = $props();

	const shown = $derived(games.filter((g) => game === ALL_GAMES || g.game === game));
	const kinds = $derived(new Set(shown.map((g) => g.game)));
	const card = (label: string, of: readonly PlayedGame[]) => {
		const wins = of.filter(won).length;
		const rate = winRate(wins, of.filter(decided).length);
		return {
			label,
			value: intl.number(wins),
			...(rate === undefined ? {} : { share: intl.number(rate, { style: 'percent' }) })
		};
	};
	const stats = $derived([
		{ label: t('history.games'), value: intl.number(shown.length) },
		card(t('history.youWon'), shown),
		// Each side's own only among one game's, whose sides they are.
		...(kinds.size === 1
			? gameTeams([...kinds][0]).map((team) =>
					card(
						t('history.wonAs', { team: team.name }),
						shown.filter((g) => g.me.alignment === team.id)
					)
				)
			: [])
	]);
</script>

<PageSection title={t('history.summary')}><StatCards {stats} testid="played-summary" /></PageSection
>

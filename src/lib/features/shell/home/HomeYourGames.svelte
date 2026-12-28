<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ResolvedPathname } from '$app/types';
	import {
		lastGame,
		lastGameCard,
		lastGameHref,
		lastGameId,
		openLastGame,
		type LastGame
	} from '#lib/features/game/last-game.svelte.ts';
	import { recentPreviews } from '#lib/features/room/recent-previews.svelte.ts';
	import ResumeGameRow from '#lib/features/room/ResumeGameRow.svelte';
	import { locale, t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';

	/**
	 * Home's Your games (plan M191): the newest games to go back to in one list, however each was
	 * played, without the last one, which Home shows above New game. Join game has them all, to
	 * delete too. `LastGameRow` on the same page looks for them.
	 */
	const ROWS = 3;
	const when = $derived(
		new Intl.DateTimeFormat(locale.current, { dateStyle: 'medium', timeStyle: 'short' })
	);
	const shownAbove = $derived(lastGame.current && lastGameId(lastGame.current));
	/** A few more than the list shows, for when a room among them turns out closed. */
	const nearest = $derived(
		lastGame.all?.filter((game) => lastGameId(game) !== shownAbove).slice(0, ROWS + 2)
	);
	const previews = recentPreviews(() =>
		(nearest ?? []).flatMap((game) => (game.kind === 'room' ? [game.code] : []))
	);
	const games = $derived(
		nearest
			?.filter((game) => game.kind !== 'room' || previews.of(game.code) !== null)
			.slice(0, ROWS)
	);

	/** The last game's card, saying which part this device plays, as the list mixes them. */
	function card(game: LastGame) {
		const shown = lastGameCard(game, when);
		if (game.kind === 'storyteller')
			return { ...shown, line: t('shell.home.asStoryteller', { line: shown.line }) };
		if (game.kind !== 'room') return shown;
		const room = previews.of(game.code);
		return {
			...shown,
			name: room?.name || shown.name,
			...(room?.logo ? { logo: room.logo } : {}),
			line: room?.storyteller
				? t('shell.home.asPlayerWith', { name: room.storyteller })
				: t('shell.home.asPlayer', { code: shown.line })
		};
	}
	const open = (game: LastGame) => {
		if (game.kind === 'local') openLastGame(game);
	};
</script>

<PageSection title={t('shell.home.yourGames')}>
	{#snippet aside()}
		<Button
			variant="quiet"
			href={`${resolve('/join-game')}#private` as ResolvedPathname}
			aria-label={t('shell.home.allGames')}>{t('shell.home.all')}</Button
		>
	{/snippet}
	{#if games?.length}
		<ul data-testid="home-your-games">
			{#each games as game (lastGameId(game))}
				<li>
					<ResumeGameRow
						{...card(game)}
						empty={t('room.noGameYet')}
						href={lastGameHref(game)}
						onclick={() => open(game)}
					/>
				</li>
			{/each}
		</ul>
	{:else if games}
		<NoneState icon="grimoire" text={t('none.games')} />
	{/if}
</PageSection>

<style>
	ul {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>

<script lang="ts">
	import { untrack } from 'svelte';
	import { arrivedGames } from '#lib/features/game/sync/arrived-games.svelte.ts';
	import { recentPreviews } from '#lib/features/room/recent-previews.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { lastGame, lastGameId } from './last-game.svelte.ts';
	import YourGameRow from './YourGameRow.svelte';

	/**
	 * The newest games to go back to in one list, however each was played (plan M191; on Join game
	 * too since plan M273, in place of As player, Players only and As Storyteller). See all opens
	 * every one, to delete too. Home leaves out the last one (`skipLast`), which it shows above
	 * New game.
	 */
	interface Props {
		/** The most to show. */
		rows: number;
		/** Side by side where there is room, as on Join game, rather than down a column. */
		across?: boolean;
		skipLast?: boolean;
	}
	let { rows, across = false, skipLast = false }: Props = $props();

	// Again whenever the account brings games.
	$effect(() => {
		void arrivedGames.count;
		untrack(() => void lastGame.refresh());
	});

	const shownAbove = $derived(skipLast && lastGame.current && lastGameId(lastGame.current));
	/** A few more than the list shows, for when a room among them turns out closed. */
	const nearest = $derived(
		lastGame.all?.filter((game) => lastGameId(game) !== shownAbove).slice(0, rows + 2)
	);
	const previews = recentPreviews(() =>
		(nearest ?? []).flatMap((game) => (game.kind === 'room' ? [game.code] : []))
	);
	const games = $derived(
		nearest
			?.filter((game) => game.kind !== 'room' || previews.of(game.code) !== null)
			.slice(0, rows)
	);
	let all = $state(false);
</script>

<PageSection title={t('shell.home.yourGames')}>
	{#snippet aside()}
		<Button
			variant="quiet"
			aria-label={t('shell.home.allGames')}
			data-testid="all-your-games"
			onclick={() => (all = true)}>{t('shell.home.seeAll')}</Button
		>
	{/snippet}
	<div class="games" class:across>
		{#if games?.length}
			<ul data-testid="your-games">
				{#each games as game (lastGameId(game))}
					<li>
						<YourGameRow {game} room={game.kind === 'room' ? previews.of(game.code) : undefined} />
					</li>
				{/each}
			</ul>
		{:else if games}
			<NoneState icon="grimoire" text={t('none.games')} />
		{/if}
	</div>
</PageSection>

<LazyDialog load={() => import('./AllYourGames.svelte')} bind:open={all} />

<style>
	/* A row's height from the start, so what is under it stays put as the games are read. */
	.across {
		min-height: 5rem;
	}
	ul {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.across ul {
		grid-template-columns: repeat(auto-fit, minmax(min(17rem, 100%), 1fr));
	}
	li {
		display: grid;
		min-width: 0;
	}
</style>

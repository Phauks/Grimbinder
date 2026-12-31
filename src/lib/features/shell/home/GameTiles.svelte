<script lang="ts">
	import { onMount, type Component } from 'svelte';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import type { HomeGame } from './home-games.ts';

	/**
	 * Home's games (plan M191), each a close-up of it in play (Trevor, 2026-12-31), opening New game with it chosen, or its Workshop page when
	 * this device hasn't got it. The tiles keep their places
	 * while the games load, so nothing moves. A narrow screen shows the first four.
	 */
	const TILES = 9;
	let games = $state.raw<readonly HomeGame[]>();
	/** Loaded with the games, so Home opens without them. */
	let Art = $state.raw<Component<{ game: HomeGame }>>();
	onMount(async () => {
		const [{ homeGames }, { default: TileArt }] = await Promise.all([
			import('./home-games.ts'),
			import('./GameTileArt.svelte')
		]);
		Art = TileArt;
		games = homeGames(TILES);
	});

	async function play(game: HomeGame) {
		const { playGame } = await import('#lib/features/library/play-file.ts');
		await playGame(game.value);
	}
</script>

{#snippet face(game: HomeGame)}
	<span class="art"
		>{#if Art}<Art {game} />{/if}</span
	>
	<span class="words">
		<span class="name">{game.name}</span>
		<span class="players">{t('shell.home.players', game.players)}</span>
	</span>
{/snippet}

<PageSection title={t('shell.home.games')}>
	{#snippet aside()}
		<Button variant="quiet" icon="search" href={resolve('/workshop/search')}
			>{t('shell.home.moreGames')}</Button
		>
	{/snippet}
	<div class="tiles">
		<ul data-testid="home-games" aria-busy={!games}>
			{#each { length: TILES }, n (n)}
				{@const game = games?.[n]}
				{#if game}
					<li>
						{#if game.item}
							<a class="tile" href={resolve('/workshop/[id]', { id: game.item })}
								>{@render face(game)}</a
							>
						{:else}
							<button type="button" class="tile" onclick={() => void play(game)}
								>{@render face(game)}</button
							>
						{/if}
					</li>
				{:else if !games}
					<li class="tile" aria-hidden="true">
						<span class="art"></span><span class="words"></span>
					</li>
				{/if}
			{/each}
		</ul>
	</div>
</PageSection>

<style>
	.tiles {
		container: game-tiles / inline-size;
	}
	ul {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li:nth-child(n + 5) {
		display: none;
	}
	@container game-tiles (min-width: 30rem) {
		ul {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
		li:nth-child(n + 5) {
			display: list-item;
		}
		li.tile:nth-child(n + 5) {
			display: grid;
		}
	}
	.tile {
		display: grid;
		grid-template-rows: auto 1fr;
		box-sizing: border-box;
		width: 100%;
		height: 100%;
		padding: 0;
		overflow: hidden;
		border: var(--control-border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		color: var(--on-surface);
		font: inherit;
		text-align: start;
		text-decoration: none;
		cursor: pointer;
	}
	li.tile {
		cursor: default;
	}
	@media (hover: hover) and (pointer: fine) {
		:is(a, button).tile:hover {
			border-color: var(--heading);
		}
	}
	.art {
		display: block;
		aspect-ratio: 16 / 9;
		overflow: hidden;
	}
	.words {
		display: grid;
		box-sizing: border-box;
		align-content: center;
		/* The same before the games are here. */
		height: 3.8rem;
		min-width: 0;
		padding: var(--space-2) var(--space-3);
	}
	.name {
		overflow: hidden;
		font-weight: var(--font-control-weight);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.players {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
</style>

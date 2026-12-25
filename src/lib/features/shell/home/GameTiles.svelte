<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import type { HomeGame } from './home-games.ts';

	/**
	 * Home's games (plan M191), each opening New game with it chosen, or its Workshop page when
	 * this device hasn't got it. The tiles keep their places
	 * while the games load, so nothing moves. A narrow screen shows the first four.
	 */
	const TILES = 9;
	let games = $state.raw<readonly HomeGame[]>();
	onMount(async () => {
		const { homeGames } = await import('./home-games.ts');
		games = homeGames(TILES);
	});

	async function play(game: HomeGame) {
		const { playGame } = await import('#lib/features/library/play-file.ts');
		await playGame(game.value);
	}
</script>

{#snippet face(game: HomeGame)}
	<span class="art">
		{#each game.pictures as src, i (src)}
			<img {src} alt="" class:middle={i === 1 || game.pictures.length === 1} />
		{:else}
			<span class="icon"><Icon name={game.icon} /></span>
		{/each}
	</span>
	<span class="words">
		<span class="name">{game.name}</span>
		<span class="players">{t('shell.home.players', game.players)}</span>
	</span>
{/snippet}

<PageSection title={t('shell.home.games')}>
	{#snippet aside()}
		<Button variant="quiet" icon="search" href={resolve('/scripts')}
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
		display: flex;
		align-items: center;
		justify-content: center;
		height: calc(5.5 * var(--u));
		background:
			radial-gradient(ellipse at 50% 110%, var(--stage-light), transparent 70%), var(--surface);
	}
	img {
		width: calc(2.6 * var(--u));
		height: calc(2.6 * var(--u));
		margin-inline: calc(-0.2 * var(--u));
		object-fit: contain;
	}
	img.middle {
		z-index: var(--z-above);
		width: calc(3.8 * var(--u));
		height: calc(3.8 * var(--u));
	}
	.icon {
		display: grid;
		color: var(--heading);
		--icon-size: calc(3.2 * var(--u));
	}
	.words {
		display: grid;
		align-content: start;
		/* Room for a name of two lines, so the tiles are one height. */
		min-height: 5.5rem;
		padding: var(--space-2) var(--space-3) var(--space-3);
	}
	.name {
		overflow-wrap: anywhere;
		font-weight: var(--font-control-weight);
		text-wrap: balance;
	}
	.players {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
</style>

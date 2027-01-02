<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import { favouriteGames } from './favourite-games.svelte.ts';
	import type { GameTab } from './game-tab.ts';

	/**
	 * The chosen game's page, beside New game's list (plan M272; Trevor, 2027-01-02, picked "A: List
	 * beside the game"): the same for every kind of game, so any two compare. What it is comes
	 * first; its settings, script, and modes and rules each have a tab, and a game without one of
	 * those has no tab for it. Every tab's content stays in place, unseen, so nothing chosen in one
	 * is lost on another (`GameTabPanel`).
	 */
	interface Props {
		game: string;
		name: string;
		author: string | undefined;
		tab: GameTab;
		/** It is played with a script, game modes and special rules. */
		scripted: boolean;
		/** Back to the list, where that isn't beside it. */
		onback: (() => void) | undefined;
		children: Snippet;
	}
	let { game, name, author, tab = $bindable(), scripted, onback, children }: Props = $props();

	const starred = $derived(favouriteGames.has(game));
	const tabs = $derived<{ value: GameTab; label: string }[]>([
		{ value: 'about', label: t('modes.gamePage.about') },
		{ value: 'settings', label: t('modes.gamePage.settings') },
		...(scripted
			? [
					{ value: 'script' as const, label: t('modes.script') },
					{ value: 'rules' as const, label: t('modes.modesAndRules') }
				]
			: [])
	]);
</script>

<article class="game" aria-label={name} data-testid="game-page">
	<header class:with-back={!!onback}>
		{#if onback}<IconButton
				icon="back"
				label={t('modes.game.allGames')}
				onclick={onback}
				data-way-back
				data-testid="new-game-back"
			/>{/if}
		<h2 data-testid="new-game-game">{name}</h2>
		<span class="author" data-testid="new-game-author"
			>{#if author}{t('player.byAuthor', { author })}{/if}</span
		>
		<!-- Stars the game for the Favourites category (Trevor, 2026-12-18). -->
		<IconButton
			icon="favourite"
			label={t(starred ? 'modes.game.unfavourite' : 'modes.game.favourite', { name })}
			aria-pressed={starred}
			onclick={() => favouriteGames.set(game, !starred)}
			data-testid="new-game-favourite"
		/>
	</header>
	<div class="tabs"><Tabs bind:value={tab} {tabs} label={name} dense /></div>
	{@render children()}
</article>

<style>
	.game {
		display: grid;
		grid-template: auto auto minmax(0, 1fr) / minmax(0, 1fr);
		min-width: 0;
		min-height: 0;
	}
	header {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
		padding: var(--space-2) var(--space-2) 0 var(--space-4);
	}
	.with-back {
		padding-inline-start: var(--space-1);
	}
	h2 {
		min-width: 0;
		margin: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 1.4rem;
		color: var(--heading);
	}
	/* The star keeps the end of the row, whether or not the author is known yet. */
	.author {
		flex: 1 1 0;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--on-surface-muted);
	}
	.tabs {
		padding-inline: var(--space-4);
	}
</style>

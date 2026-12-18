<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/**
	 * One phone passed round for a night (Trevor, 2026-12-18, "Both, one phone first"): the phone
	 * names whose turn it is and shows nothing until they say it's them. Every player takes a
	 * turn, even one with nothing to do, so the passing gives nothing away.
	 */
	interface Props {
		name: string;
		/** Changes for each new turn, so the next player starts on the cover. */
		turn: string;
		showLabel: string;
		children: Snippet;
	}

	let { name, turn, showLabel, children }: Props = $props();
	let shownFor = $state<string | undefined>();
	const shown = $derived(shownFor === turn);
</script>

{#if shown}
	<p class="who"><PlayerBadge {name} /></p>
	{@render children()}
{:else}
	<p class="lead">{t('word-games.passTo')}</p>
	<p class="who"><PlayerBadge {name} /></p>
	<div class="cover"></div>
	<div class="actions">
		<Button variant="accent" onclick={() => (shownFor = turn)} data-testid="show-turn"
			>{showLabel}</Button
		>
	</div>
{/if}

<style>
	.cover {
		flex: 1;
	}
</style>

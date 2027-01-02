<script module lang="ts">
	import { LazyView } from '#lib/ui/lazy-view.svelte.ts';

	const ask = new LazyView(() => import('./StartDialog.svelte'));
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import type { Game } from '#lib/core/model/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { soon } from '#lib/ui/lazy-view.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';

	/**
	 * Starts a secret choice, which any part of any game may ask for (plan M247): over the pane's
	 * Votes, or its Day in a game with no Votes.
	 */
	let { game }: { game: Game } = $props();
	let open = $state(false);
	onMount(() => soon(ask));
</script>

<Button data-secret-choice onclick={() => (open = true)}>{t('secret-choice.title')}</Button>
{#if ask.current}<ask.current bind:open {game} />{/if}

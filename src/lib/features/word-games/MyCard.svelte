<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';

	/**
	 * A player's own card while the game goes on, on their own device: in sight beside a wide
	 * table, behind a button on a phone, which others round the table can see.
	 */
	interface Props {
		wide: boolean;
		testid: string;
		children: Snippet;
	}

	let { wide, testid, children }: Props = $props();
	let open = $state(false);
</script>

{#if wide}
	<div data-testid={testid}>
		<span class="lead">{t('word-games.yourCard')}</span>
		<p class="card">{@render children()}</p>
	</div>
{:else}
	<Button variant="quiet" onclick={() => (open = true)}>{t('word-games.yourCard')}</Button>
	<Dialog bind:open title={t('word-games.yourCard')}>
		<p class="card">{@render children()}</p>
	</Dialog>
{/if}

<style>
	.card {
		display: grid;
		margin: 0;
	}
	.card :global(strong) {
		font-size: 1.5rem;
	}
	.card :global(button) {
		margin-top: var(--space-2);
	}
</style>

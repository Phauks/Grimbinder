<script lang="ts">
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';

	/**
	 * The tour, offered on Home under the room code until this device has played (plan M223;
	 * Trevor, 2026-12-31, picked "A: A card on Home"). Nobody is stopped by it: it only opens when
	 * someone presses it.
	 */
	const id = $props.id();
	let open = $state(false);
</script>

<section aria-labelledby="{id}-title" data-testid="tour-card">
	<h2 id="{id}-title">{t('tour.new')}</h2>
	<p>{t('tour.offer')}</p>
	<div class="acts">
		<Button icon="resume" onclick={() => (open = true)}>{t('tour.take')}</Button>
		<Button variant="quiet" icon="faq" href={resolve('/faq')}>{t('shell.faq')}</Button>
	</div>
</section>
<LazyDialog load={() => import('./TourDialog.svelte')} bind:open />

<style>
	/* The room code's box over it (JoinPanel), in the same column. */
	section {
		box-sizing: border-box;
		width: 100%;
		max-width: calc(28 * var(--u));
		margin-inline: auto;
		padding: var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
	}
	h2 {
		margin: 0 0 var(--space-2);
		color: var(--heading);
		font-size: var(--section-title-size);
	}
	p {
		margin: 0 0 var(--space-3);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>

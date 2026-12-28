<script lang="ts">
	import type { WorkshopItem, WorkshopPage } from '#lib/core/workshop/workshop.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Placeholder from '#lib/ui/primitives/Placeholder.svelte';
	import { reviewSummary } from './workshop-text.ts';

	/**
	 * Keeping an item, apart from Download and Play (Trevor, 2026-12-18): Favourite and Add to
	 * Collection, over what people think of it. Reviews and issues are written in their tabs.
	 */
	interface Props {
		/** None until it is here: the buttons keep their places, disabled. */
		page: WorkshopPage | undefined;
		/** The item, which a list may have brought before its page. */
		item: WorkshopItem | undefined;
		onFavourite: () => void;
		/** Adds it to one of your collections. */
		onCollect: () => void;
	}
	let { page, item, onFavourite, onCollect }: Props = $props();
</script>

<div class="keep">
	<div class="buttons">
		<Button
			icon="favourite"
			disabled={!page}
			aria-pressed={page?.favourite ?? false}
			aria-label={page?.favourite ? t('workshop.unfavourite') : t('workshop.favourite')}
			onclick={onFavourite}>{t('workshop.favourite')}</Button
		>
		<!-- A collection never holds another. -->
		<Button
			icon="bundle"
			disabled={!page || page.hidden || page.item.kind === 'bundle'}
			onclick={onCollect}>{t('workshop.collect')}</Button
		>
	</div>
	<p class="line">
		{#if page}{reviewSummary(page.reviews)}{:else}<Placeholder width="8rem" />{/if} ·
		<span data-testid="workshop-favourites"
			>{#if item}{t('workshop.favouriteCount', { count: item.favourites })}{:else}<Placeholder
					width="5rem"
				/>{/if}</span
		>
	</p>
</div>

<style>
	.keep {
		display: grid;
		gap: var(--space-2);
	}
	.buttons {
		display: grid;
		/* Side by side while both fit, else one under the other. */
		grid-template-columns: repeat(auto-fit, minmax(calc(10 * var(--u)), 1fr));
		gap: var(--space-2);
	}
	.line {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.9em;
		font-variant-numeric: tabular-nums;
	}
</style>

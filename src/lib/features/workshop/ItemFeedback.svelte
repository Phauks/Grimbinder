<script lang="ts">
	import type { WorkshopItem, WorkshopPage } from '#lib/core/workshop/workshop.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Placeholder from '#lib/ui/primitives/Placeholder.svelte';
	import { reviewSummary } from './workshop-text.ts';

	/**
	 * What people think of an item, and saying so yourself, apart from Download and Play
	 * (Trevor, 2026-12-18): its reviews and favourites, then Review, Favourite, Add to
	 * Collection and New issue.
	 */
	interface Props {
		/** None until it is here: the buttons keep their places, disabled. */
		page: WorkshopPage | undefined;
		/** The item, which a list may have brought before its page. */
		item: WorkshopItem | undefined;
		/** Never off once the page is here: it says why when someone can't review (Trevor, 2026-12-25). */
		onReview: () => void;
		onFavourite: () => void;
		/** Adds it to one of your collections. */
		onCollect: () => void;
		onIssue: () => void;
	}
	let { page, item, onReview, onFavourite, onCollect, onIssue }: Props = $props();
</script>

<PageSection title={t('workshop.feedback')}>
	<p class="line">
		{#if page}{reviewSummary(page.reviews)}{:else}<Placeholder width="8rem" />{/if} ·
		<span data-testid="workshop-favourites"
			>{#if item}{t('workshop.favouriteCount', { count: item.favourites })}{:else}<Placeholder
					width="5rem"
				/>{/if}</span
		>
	</p>
	<div class="buttons">
		<Button icon={page?.reviews.mine ? 'edit' : 'recommend'} disabled={!page} onclick={onReview}
			>{page?.reviews.mine ? t('workshop.review.yours') : t('workshop.review.button')}</Button
		>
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
		<Button icon="report" disabled={!page || page.hidden} onclick={onIssue}
			>{t('workshop.issue.new')}</Button
		>
	</div>
</PageSection>

<style>
	.line {
		margin: 0 0 var(--space-2);
		color: var(--on-surface-muted);
		font-variant-numeric: tabular-nums;
	}
	.buttons {
		display: grid;
		/* The longer label's column is wider on a phone, so it stays on one line. */
		grid-template-columns: auto auto;
		gap: var(--space-2);
	}
</style>

<script lang="ts">
	import { versionLabel } from '#lib/core/workshop/workshop-version.ts';
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import type { WorkshopReview, WorkshopReviews } from '#lib/core/workshop/workshop-reviews.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import AuthorLink from './AuthorLink.svelte';
	import PostHead from './PostHead.svelte';
	import { workshopBlocked } from './workshop-blocked.svelte.ts';
	import { removeReview } from './workshop-api.ts';
	import { reviewSummary, sinceText } from './workshop-text.ts';

	/**
	 * An item page's Reviews tab (round 2, approved by Trevor 2026-12-18): how many recommend
	 * it, your own review or the question first, then everyone's, newest first. Any review can
	 * be reported; its writer deletes it, and an admin may delete any.
	 */
	interface Props {
		item: WorkshopItem;
		reviews: WorkshopReviews;
		/** Why the reader can't review it, such as working on it themselves. */
		cant: string | undefined;
		/** Opens the review dialog, set to what was tapped. */
		onWrite: (recommend?: boolean) => void;
		onChanged: (reviews: WorkshopReviews) => void;
	}
	let { item, reviews, cant, onWrite, onChanged }: Props = $props();

	/** Without what the people you block wrote. */
	const shown = $derived(reviews.list.filter((review) => !workshopBlocked.review(review.id)));

	/** The review Delete asks about; kept while the dialog closes, which is before it is confirmed. */
	let deleting = $state.raw<WorkshopReview | undefined>();
	let asking = $state(false);

	function askDelete(review: WorkshopReview) {
		deleting = review;
		asking = true;
	}

	async function confirmDelete() {
		const review = deleting;
		if (!review) return;
		try {
			onChanged(await removeReview(item.id, review.id));
		} catch (e) {
			toast(t('workshop.review.deleteFailed'), errorMessage(e));
		}
	}
</script>

{#snippet verdict(review: WorkshopReview)}
	<span class="verdict" class:down={!review.recommend}>
		<Icon name={review.recommend ? 'recommend' : 'notRecommend'} />
		{review.recommend ? t('workshop.review.recommended') : t('workshop.review.notRecommended')}
	</span>
{/snippet}

{#snippet words(review: WorkshopReview)}
	<p class="text">{review.text}</p>
	<p class="muted">
		{t('workshop.versionName', { version: versionLabel(review.version) })} · {review.edited
			? t('workshop.review.edited', { when: sinceText(review.at) })
			: sinceText(review.at)}
	</p>
{/snippet}

<p class="score" data-testid="workshop-score">
	<Icon name="recommend" />
	{reviewSummary(reviews)}
</p>

{#if reviews.mine}
	{@const own = reviews.mine}
	<article class="card" data-testid="workshop-my-review">
		<PostHead>
			<h2 class="who">{t('workshop.review.yours')}</h2>
			{@render verdict(own)}
			{#snippet tools()}
				<IconButton icon="edit" label={t('workshop.review.edit')} onclick={() => onWrite()} />
				<DeleteButton label={t('workshop.review.deleteYours')} onclick={() => askDelete(own)} />
			{/snippet}
		</PostHead>
		{@render words(own)}
	</article>
{:else if cant}
	<p class="muted" data-testid="workshop-cant-review">{t('workshop.review.cantTitle')}. {cant}</p>
{:else}
	<div class="card">
		<h2 class="who">{t('workshop.review.ask', { name: item.name })}</h2>
		<div class="answers">
			<Button icon="recommend" onclick={() => onWrite(true)}
				>{t('workshop.review.answerYes')}</Button
			>
			<Button icon="notRecommend" onclick={() => onWrite(false)}
				>{t('workshop.review.answerNo')}</Button
			>
		</div>
	</div>
{/if}

{#if shown.length === 0}
	{#if !reviews.mine}<NoneState icon="recommend" text={t('none.reviews')} />{/if}
{:else}
	<ul class="rows" data-testid="workshop-reviews">
		{#each shown as review (review.id)}
			<li class="review">
				<PostHead>
					<AuthorLink name={review.author} />
					{@render verdict(review)}
					{#snippet tools()}
						<IconButton
							icon="flag"
							label={t('workshop.review.report', { name: review.author })}
							onclick={() =>
								reportDialog.show({
									kind: 'workshop',
									title: t('workshop.review.reportTitle', {
										name: review.author,
										item: item.name
									}),
									about: { kind: 'item', id: item.id }
								})}
						/>
						{#if account.admin}
							<DeleteButton
								label={t('workshop.review.deleteOf', { name: review.author })}
								onclick={() => askDelete(review)}
							/>
						{/if}
					{/snippet}
				</PostHead>
				{@render words(review)}
			</li>
		{/each}
	</ul>
{/if}

<ConfirmDialog
	bind:open={asking}
	title={t('workshop.review.deleteTitle')}
	description={t('workshop.review.deleteText')}
	danger
	onConfirm={() => void confirmDelete()}
/>

<style>
	.score,
	.verdict {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
	}
	.score {
		margin-bottom: var(--space-3);
	}
	.down,
	.muted {
		color: var(--on-surface-muted);
	}
	.muted {
		margin: 0;
		font-size: 0.9em;
	}
	.card {
		display: grid;
		gap: var(--space-2);
		margin-bottom: var(--space-3);
		padding: var(--space-3);
		border: var(--card-border);
		border-color: var(--accent);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
	}
	.who {
		margin: 0;
		color: var(--heading);
		font: inherit;
		letter-spacing: 0.04em;
	}
	.answers {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-2);
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
	.review {
		display: grid;
		gap: var(--space-1);
		padding-block: var(--space-2);
		border-bottom: var(--card-border);
	}
	.text {
		margin: 0;
		white-space: pre-line;
		overflow-wrap: anywhere;
	}
</style>

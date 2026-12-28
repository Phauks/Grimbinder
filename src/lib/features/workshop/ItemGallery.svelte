<script lang="ts">
	import type { Snippet } from 'svelte';
	import { picturePath } from '#lib/core/workshop/workshop-pictures.ts';
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { withProfile, type CreditedAccount } from '#lib/core/workshop/credited-accounts.ts';
	import { picturePlace } from '#lib/core/workshop/item-credits.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { swipe } from '#lib/ui/swipe.ts';
	import PictureDialog from './PictureDialog.svelte';

	/**
	 * An item's gallery at the top of its page (Trevor, 2026-12-28, picked "C"): its kind's live
	 * preview first, then its pictures, each opening full size. Every slide shares one place, so
	 * choosing another moves nothing under it.
	 */
	interface Props {
		item: Pick<WorkshopItem, 'id' | 'pictures' | 'credits'>;
		/** Whose account each credited name is. */
		accounts?: readonly CreditedAccount[];
		/** The kind's live preview. */
		preview?: Snippet;
	}
	let { item, accounts = [], preview }: Props = $props();

	const pictures = $derived((item.pictures ?? []).map((hash) => picturePath(item.id, hash)));
	/** The slide the pictures start at. */
	const first = $derived(preview ? 1 : 0);
	const count = $derived(first + pictures.length);
	let chosen = $state(0);
	const at = $derived(Math.max(0, Math.min(chosen, count - 1)));
	/** The picture on show; -1 on the preview. */
	const picture = $derived(at - first);
	const shown = $derived(Math.max(0, picture));

	const step = (by: -1 | 1) => (chosen = (at + by + count) % count);
	/** Full size, only the pictures. */
	const stepPicture = (by: -1 | 1) =>
		(chosen = first + ((shown + by + pictures.length) % pictures.length));

	let open = $state(false);
	/** Who made the one that is on show. */
	const people = $derived(
		(
			item.credits?.find(({ place }) => place === picturePlace(item.pictures?.[shown] ?? ''))
				?.people ?? []
		).map((person) => withProfile(accounts, person))
	);
	const position = $derived(t('workshop.pictures.of', { n: shown + 1, total: pictures.length }));
</script>

{#if count}
	<div class="gallery" data-testid="workshop-gallery">
		<div class="stage">
			{#if preview}
				<div class="preview" class:away={picture >= 0}>{@render preview()}</div>
			{/if}
			{#if pictures.length}
				<div class="picture" class:away={picture < 0} {@attach swipe(step)}>
					<button
						type="button"
						class="open"
						aria-label={t('workshop.pictures.open', { n: shown + 1 })}
						onclick={() => (open = true)}
						><img src={pictures[shown]} alt="" decoding="async" draggable="false" /></button
					>
					{#if count > 1}
						<span class="arrow before">
							<IconButton
								icon="back"
								label={t('workshop.pictures.previous')}
								onclick={() => step(-1)}
							/>
						</span>
						<span class="arrow after">
							<IconButton
								icon="forward"
								label={t('workshop.pictures.next')}
								onclick={() => step(1)}
							/>
						</span>
					{/if}
					{#if pictures.length > 1}<span class="position">{position}</span>{/if}
				</div>
			{/if}
		</div>
		{#if count > 1}
			<ul>
				{#if preview}
					<li>
						<button
							type="button"
							class="thumb"
							aria-label={t('workshop.preview')}
							aria-current={picture < 0}
							onclick={() => (chosen = 0)}><Icon name="preview" /></button
						>
					</li>
				{/if}
				{#each pictures as src, i (i)}
					<li>
						<button
							type="button"
							class="thumb"
							aria-label={t('workshop.pictures.show', { n: i + 1 })}
							aria-current={picture === i}
							onclick={() => (chosen = first + i)}
							><img {src} alt="" loading="lazy" decoding="async" draggable="false" /></button
						>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
	{#if pictures.length}
		<PictureDialog
			bind:open
			name={t('workshop.pictures.one', { n: shown + 1 })}
			src={pictures[shown]}
			{people}
			onStep={pictures.length > 1 ? stepPicture : undefined}
		/>
	{/if}
{/if}

<style>
	.gallery {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
		min-width: 0;
	}
	.stage {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
	}
	.stage > * {
		grid-area: 1 / 1;
		min-width: 0;
	}
	.away {
		visibility: hidden;
	}
	.picture {
		position: relative;
		align-self: start;
		width: 100%;
		aspect-ratio: 16 / 9;
		max-height: 60dvh;
		border: var(--card-border);
		border-radius: var(--radius-md);
		background: var(--artwork-ground);
		overflow: hidden;
		touch-action: pan-y pinch-zoom;
	}
	.open {
		display: block;
		width: 100%;
		height: 100%;
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
	.arrow {
		position: absolute;
		top: 50%;
		translate: 0 -50%;
		border-radius: var(--radius-full);
		background: var(--surface-raised);
	}
	.before {
		inset-inline-start: var(--space-2);
	}
	.after {
		inset-inline-end: var(--space-2);
	}
	/* Lower left: a preview's own buttons sit lower right. */
	.position {
		position: absolute;
		inset-inline-start: var(--space-2);
		bottom: var(--space-2);
		padding: 0 var(--space-2);
		border-radius: var(--radius-full);
		background: var(--surface-raised);
		font-size: 0.85rem;
		font-variant-numeric: tabular-nums;
		pointer-events: none;
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(calc(7 * var(--u)), 1fr));
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	@media (max-width: 40rem) {
		ul {
			grid-template-columns: repeat(auto-fill, minmax(calc(4 * var(--u)), 1fr));
		}
	}
	.thumb {
		display: grid;
		place-items: center;
		width: 100%;
		min-height: var(--tap-target);
		aspect-ratio: 16 / 9;
		padding: 0;
		border: var(--card-border);
		border-radius: var(--radius-sm);
		background: var(--artwork-ground);
		color: var(--on-surface);
		overflow: hidden;
		cursor: pointer;
	}
	.thumb img {
		grid-area: 1 / 1;
		min-height: 0;
	}
	.thumb[aria-current='true'] {
		border-color: var(--accent);
		outline: 0.125rem solid var(--accent);
		outline-offset: -0.125rem;
	}
</style>

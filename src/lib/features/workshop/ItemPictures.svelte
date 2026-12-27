<script lang="ts">
	import { picturePath } from '#lib/core/workshop/workshop-pictures.ts';
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { withProfile, type CreditedAccount } from '#lib/core/workshop/credited-accounts.ts';
	import { picturePlace } from '#lib/core/workshop/item-credits.ts';
	import PictureDialog from './PictureDialog.svelte';

	/**
	 * An item's pictures under its description, in one row that scrolls sideways; each opens full
	 * size (Trevor, 2026-12-24, mockups-15 B).
	 */
	interface Props {
		item: Pick<WorkshopItem, 'id' | 'pictures' | 'credits'>;
		/** Whose account each credited name is. */
		accounts?: readonly CreditedAccount[];
	}
	let { item, accounts = [] }: Props = $props();

	let open = $state(false);
	let shown = $state(0);
	/** Who made the one that is open. */
	const people = $derived(
		(
			item.credits?.find(({ place }) => place === picturePlace(item.pictures?.[shown] ?? ''))
				?.people ?? []
		).map((person) => withProfile(accounts, person))
	);
	const pictures = $derived((item.pictures ?? []).map((hash) => picturePath(item.id, hash)));
</script>

{#if pictures.length}
	<ul data-testid="workshop-pictures">
		{#each pictures as src, i (src)}
			<li>
				<button
					type="button"
					aria-label={t('workshop.pictures.open', { n: i + 1 })}
					onclick={() => {
						shown = i;
						open = true;
					}}><img {src} alt="" loading="lazy" decoding="async" draggable="false" /></button
				>
			</li>
		{/each}
	</ul>
	<PictureDialog
		bind:open
		name={t('workshop.pictures.one', { n: shown + 1 })}
		src={pictures[shown]}
		{people}
	/>
{/if}

<style>
	ul {
		display: flex;
		gap: var(--space-2);
		margin: var(--space-3) 0 0;
		padding: 0;
		overflow-x: auto;
		list-style: none;
	}
	li {
		flex: 0 0 min(20rem, 78%);
	}
	button {
		display: block;
		width: 100%;
		aspect-ratio: 16 / 9;
		padding: 0;
		border: var(--card-border);
		border-radius: var(--radius-md);
		background: var(--artwork-ground);
		overflow: hidden;
		cursor: pointer;
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
</style>

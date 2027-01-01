<script lang="ts" module>
	import type { TakeTo } from '#lib/core/open-table/acts.ts';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

	const ICONS: Record<TakeTo, IconSlot> = {
		hand: 'takeInHand',
		table: 'add',
		'draw-top': 'sortAscending',
		'draw-bottom': 'sortDescending',
		discard: 'bundle',
		removed: 'leave'
	};
</script>

<script lang="ts" generics="T extends TakeTo">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';

	/** Where a chosen card can go; each place is always there, and off where it can't go now. */
	interface Props {
		places: readonly T[];
		can: (to: T) => boolean;
		onmove: (to: T) => void;
	}
	let { places, can, onmove }: Props = $props();
</script>

<section data-testid="open-table-move-to" class:six={places.length > 4}>
	<h3>{t('open-table.moveTo')}</h3>
	<div class="places">
		{#each places as to (to)}
			<Button
				icon={ICONS[to]}
				variant={to === 'hand' ? 'accent' : 'solid'}
				disabled={!can(to)}
				onclick={() => onmove(to)}>{t(`open-table.to.${to as TakeTo}`)}</Button
			>
		{/each}
	</div>
</section>

<style>
	section {
		container-type: inline-size;
	}
	h3 {
		margin: 0 0 var(--space-2);
		font-size: 1rem;
	}
	.places {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-2);
	}
	.places :global(button) {
		gap: var(--space-1);
		padding-inline: var(--space-1);
	}
	/* In a phone's sheet they take two rows, so the cards over them have the room. */
	@container (min-width: 20rem) {
		.six .places {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
		.six .places :global(button .icon) {
			display: none;
		}
	}
</style>

<script lang="ts">
	import type { TableAct } from '#lib/core/open-table/acts.ts';
	import type { ShownPiece } from '#lib/core/open-table/pieces.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';

	/**
	 * What is done with the dice of the open table, over the hand (Trevor, 2027-01-01: "make sure
	 * users can pick dice and sort dice"): rolls and lines up the picked ones, or all of them. It
	 * is always there, so a first die never moves the table.
	 */
	interface Props {
		dice: readonly ShownPiece[];
		picked: readonly ShownPiece[];
		/** Opens what else can be done with the one picked, where no pane shows it. */
		onmore?: () => void;
		/** They are up close for a Big roll. */
		big: boolean;
		/** Brings them there or puts them back, where the device can draw it. */
		onbig?: () => void;
		disabled: boolean;
		onact: (act: TableAct) => void;
	}
	let { dice, picked, onmore, big, onbig, disabled, onact }: Props = $props();

	const loose = $derived((picked.length ? picked : dice).filter(({ locked }) => !locked));
	const off = $derived(disabled || !loose.length);
	const these = $derived(picked.length || big ? { ids: loose.map(({ id }) => id) } : {});
</script>

<div class="bar" data-testid="open-table-dice-bar">
	{#if onmore}<IconButton
			icon="more"
			label={t('open-table.moreDice')}
			disabled={disabled || big || picked.length !== 1}
			onclick={onmore}
		/>{/if}
	<IconButton
		icon="sort"
		label={t('open-table.sortDice')}
		disabled={off}
		onclick={() => onact({ do: 'sort', ...these })}
	/>
	<IconButton
		icon="bigRoll"
		label={t('open-table.bigRoll')}
		aria-pressed={big}
		disabled={!big && (off || !onbig)}
		onclick={onbig}
		data-testid="open-table-big"
	/>
	<Button
		icon="roll"
		disabled={off}
		onclick={() => onact({ do: 'roll', ...these, ...(big && { big: true }) })}
		>{picked.length
			? t('open-table.rollPicked', { count: loose.length })
			: t('open-table.rollAll')}</Button
	>
</div>

<style>
	.bar {
		display: flex;
		gap: var(--space-1);
		margin-inline-start: auto;
	}
	/* As wide for a number as for all of them, so nothing beside it moves. */
	.bar > :global(:last-child) {
		min-width: 7.5rem;
	}
</style>

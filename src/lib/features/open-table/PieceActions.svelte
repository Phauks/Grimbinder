<script lang="ts">
	import type { TableAct } from '#lib/core/open-table/acts.ts';
	import { canHold, hasBack, turnsRound, type ShownPiece } from '#lib/core/open-table/pieces.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import LiveActions from './LiveActions.svelte';
	import PieceTop from './PieceTop.svelte';

	/**
	 * What can be done with the chosen piece of the open table: in the pane beside a wide table,
	 * and in a sheet on a phone, whose title is the piece's name already (`titled`). Every button
	 * is always there, and off where this piece has no use for it.
	 */
	interface Props {
		piece: ShownPiece;
		titled?: boolean;
		disabled: boolean;
		onact: (act: TableAct) => void;
		/** Opens it up close. */
		onread: () => void;
	}
	let { piece, titled = false, disabled, onact, onread }: Props = $props();

	const id = $derived(piece.id);
	const live = $derived(!!piece.die || piece.counter !== undefined || !!piece.clock);
	const bag = $derived(piece.shape === 'bag');
	const many = $derived.by(() => {
		if (bag)
			return piece.count ? t('open-table.inBag', { count: piece.count }) : t('open-table.bagEmpty');
		return piece.count > 1
			? t(`open-table.many.${piece.shape}`, { count: piece.count })
			: undefined;
	});
	const lines = $derived(
		[
			many,
			piece.down ? t('open-table.faceDown') : undefined,
			piece.locked ? t('open-table.locked') : undefined
		].filter((line) => line !== undefined)
	);
	/** A pile of more than one, or a bag with something in it. */
	const holdsMore = $derived(bag ? piece.count > 0 : piece.count > 1);
	const hidden = $derived(holdsMore || (!!piece.down && canHold(piece.shape)));
</script>

<div class="piece" data-testid="piece-actions">
	<PieceTop
		{onread}
		{piece}
		{titled}
		about={lines.join(' · ') || t(`open-table.shape.${piece.shape}`)}
	>
		{#snippet end()}<DeleteButton
				label={t('open-table.remove')}
				disabled={disabled || !!piece.locked}
				onclick={() => onact({ do: 'remove', id })}
			/>{/snippet}
	</PieceTop>
	<div class="actions">
		{#if live}<LiveActions {piece} {disabled} {onact} />{:else}{@render pile()}{/if}
		<Button
			icon="rotateClockwise"
			disabled={disabled || !turnsRound(piece.shape)}
			onclick={() => onact({ do: 'rotate', id })}>{t('open-table.rotate')}</Button
		>
		<Button
			icon={piece.locked ? 'unlock' : 'lock'}
			{disabled}
			onclick={() => onact({ do: 'lock', id, on: !piece.locked })}
			>{t(piece.locked ? 'open-table.unlock' : 'open-table.lock')}</Button
		>
	</div>
</div>

{#snippet pile()}
	<Button
		icon="add"
		disabled={disabled || !holdsMore}
		onclick={() => onact({ do: 'take', id, to: 'table' })}>{t('open-table.takeOne')}</Button
	>
	<Button
		icon="takeInHand"
		disabled={disabled || !(bag ? holdsMore : canHold(piece.shape) && !piece.locked)}
		onclick={() => onact({ do: 'take', id, to: 'hand' })}>{t('open-table.toHand')}</Button
	>
	<Button
		icon="random"
		disabled={disabled || bag || !holdsMore}
		onclick={() => onact({ do: 'shuffle', id })}>{t('open-table.shuffle')}</Button
	>
	<Button icon="deal" disabled={disabled || !holdsMore} onclick={() => onact({ do: 'deal', id })}
		>{piece.deal ? t('open-table.dealEach', { count: piece.deal }) : t('open-table.deal')}</Button
	>
	<Button icon="show" disabled={disabled || !hidden} onclick={() => onact({ do: 'look', id })}
		>{t('open-table.look')}</Button
	>
	<Button
		icon="swap"
		disabled={disabled || !hasBack(piece.shape)}
		onclick={() => onact({ do: 'turn-over', id })}>{t('open-table.turnOver')}</Button
	>
{/snippet}

<style>
	.piece {
		display: grid;
		gap: var(--space-3);
	}
	.actions {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-2);
	}
</style>

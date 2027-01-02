<script lang="ts">
	import type { TableAct } from '#lib/core/open-table/acts.ts';
	import { mayLook } from '#lib/core/open-table/pile-use.ts';
	import { drawPileOf, pileWith } from '#lib/core/open-table/piles.ts';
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
		/** Everything on the table, for the piles that go with this one. */
		pieces: readonly ShownPiece[];
		/** Who acts, by member id. */
		me: string | undefined;
		titled?: boolean;
		disabled: boolean;
		onact: (act: TableAct) => void;
		onlook: () => void;
		onsettings: () => void;
		/** Opens it up close. */
		onread: () => void;
	}
	let {
		piece,
		pieces,
		me,
		titled = false,
		disabled,
		onact,
		onlook,
		onsettings,
		onread
	}: Props = $props();

	const id = $derived(piece.id);
	const live = $derived(!!piece.die || piece.counter !== undefined || !!piece.clock);
	const bag = $derived(piece.shape === 'bag');
	const many = $derived.by(() => {
		if (bag)
			return piece.count ? t('open-table.inBag', { count: piece.count }) : t('open-table.bagEmpty');
		return piece.count > 1 || piece.use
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
	const holdsMore = $derived(piece.count > (bag || piece.use ? 0 : 1));
	/** Cards and tokens, which go in piles. */
	const held = $derived(canHold(piece.shape));
	const discards = $derived.by(() => {
		if (!piece.use) return undefined;
		const deck = piece.use.as === 'draw' ? piece : drawPileOf(piece, pieces);
		const pile = deck && pileWith('discard', deck, pieces);
		return pile && (piece === deck || pile.id === piece.id) ? pile : undefined;
	});
	/** There is one to draw, out of the discards if need be. */
	const draws = $derived(piece.count > 0 || (!!piece.use?.refill && (discards?.count ?? 0) > 0));
	/** The top one of a pile, or the piece itself. */
	const sends = (to: 'discard' | 'removed') =>
		onact(holdsMore ? { do: 'take', id, to } : { do: 'send', id, to });
	const hidden = $derived(
		(holdsMore || (!!piece.down && held && piece.count > 0)) && mayLook(piece.use, me)
	);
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
		icon="takeInHand"
		variant={held ? 'accent' : 'solid'}
		disabled={disabled || !(bag || piece.use ? draws : held && (holdsMore || !piece.locked))}
		onclick={() => onact({ do: 'take', id, to: 'hand' })}
		>{t(piece.use ? 'open-table.drawCard' : 'open-table.toHand')}</Button
	>
	<Button icon="show" disabled={disabled || !hidden} onclick={onlook}
		>{t(bag ? 'open-table.look' : 'open-table.lookThrough')}</Button
	>
	<Button
		icon="add"
		disabled={disabled || !holdsMore}
		onclick={() => onact({ do: 'take', id, to: 'table' })}>{t('open-table.takeOne')}</Button
	>
	<Button
		icon="random"
		disabled={disabled || bag || piece.count < 2}
		onclick={() => onact({ do: 'shuffle', id })}>{t('open-table.shuffle')}</Button
	>
	<Button icon="deal" disabled={disabled || !holdsMore} onclick={() => onact({ do: 'deal', id })}
		>{t('open-table.deal')}</Button
	>
	<Button
		icon="swap"
		disabled={disabled || !hasBack(piece.shape)}
		onclick={() => onact({ do: 'turn-over', id })}>{t('open-table.turnOver')}</Button
	>
	{#if held}
		<Button
			icon="refresh"
			disabled={disabled || !discards?.count}
			onclick={() => onact({ do: 'shuffle-in', id })}>{t('open-table.shuffleIn')}</Button
		>
		{#each ['discard', 'removed'] as const as to (to)}
			<Button
				icon={to === 'discard' ? 'bundle' : 'leave'}
				disabled={disabled ||
					piece.use?.as === to ||
					!piece.count ||
					(!holdsMore && !!piece.locked)}
				onclick={() => sends(to)}>{t(`open-table.send.${to}`)}</Button
			>
		{/each}
		<Button icon="settings" {disabled} onclick={onsettings}>{t('open-table.settings')}</Button>
	{/if}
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
	.actions > :global(button) {
		gap: var(--space-1);
		padding-inline: var(--space-1);
	}
</style>

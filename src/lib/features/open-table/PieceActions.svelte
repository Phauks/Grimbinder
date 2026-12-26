<script lang="ts">
	import type { TableAct } from '#lib/core/open-table/acts.ts';
	import type { ShownPiece } from '#lib/core/open-table/pieces.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import PieceFace from './PieceFace.svelte';
	import { pieceName } from './piece-words.ts';

	/**
	 * What can be done with the chosen piece of the open table: in the pane beside a wide table,
	 * and in a sheet on a phone, whose title is the piece's name already (`titled`).
	 */
	interface Props {
		piece: ShownPiece;
		titled?: boolean;
		disabled: boolean;
		onact: (act: TableAct) => void;
	}
	let { piece, titled = false, disabled, onact }: Props = $props();

	const id = $derived(piece.id);
	const lines = $derived(
		[
			piece.count > 1 ? t(`open-table.many.${piece.shape}`, { count: piece.count }) : undefined,
			piece.down ? t('open-table.faceDown') : undefined,
			piece.locked ? t('open-table.locked') : undefined
		].filter((line) => line !== undefined)
	);
</script>

<div class="piece" data-testid="piece-actions">
	<div class="top">
		<span class="thumb" data-shape={piece.shape}><PieceFace {piece} /></span>
		<div class="about">
			{#if !titled}<h2>{pieceName(piece)}</h2>{/if}
			<p>{lines.join(' · ') || t(`open-table.shape.${piece.shape}`)}</p>
		</div>
		<DeleteButton
			label={t('open-table.remove')}
			disabled={disabled || !!piece.locked}
			onclick={() => onact({ do: 'remove', id })}
		/>
	</div>
	<div class="actions">
		<Button
			icon="add"
			disabled={disabled || piece.count < 2}
			onclick={() => onact({ do: 'take', id })}>{t('open-table.takeOne')}</Button
		>
		<Button icon="swap" {disabled} onclick={() => onact({ do: 'turn-over', id })}
			>{t('open-table.turnOver')}</Button
		>
		<Button icon="rotateClockwise" {disabled} onclick={() => onact({ do: 'rotate', id })}
			>{t('open-table.rotate')}</Button
		>
		<Button
			icon={piece.locked ? 'unlock' : 'lock'}
			{disabled}
			onclick={() => onact({ do: 'lock', id, on: !piece.locked })}
			>{t(piece.locked ? 'open-table.unlock' : 'open-table.lock')}</Button
		>
	</div>
</div>

<style>
	.piece {
		display: grid;
		gap: var(--space-3);
	}
	.top {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}
	.thumb {
		--piece-width: 4rem;
		flex: none;
		width: var(--piece-width);
		aspect-ratio: 5 / 7;
	}
	.thumb[data-shape='token'] {
		aspect-ratio: 1;
	}
	.thumb[data-shape='board'] {
		--piece-width: 7rem;
		aspect-ratio: 3 / 2;
	}
	.about {
		flex: 1;
		min-width: 0;
	}
	h2,
	p {
		margin: 0;
		overflow-wrap: anywhere;
	}
	h2 {
		font-size: var(--section-title-size);
	}
	p {
		color: var(--on-surface-muted);
	}
	.actions {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-2);
	}
</style>

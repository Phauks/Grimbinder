<script lang="ts">
	import {
		mostCopies,
		withKind,
		type DraftPiece,
		type PieceKind
	} from '#lib/core/open-table/table-draft.ts';
	import { hasBack, type PieceFace as Face } from '#lib/core/open-table/pieces.ts';
	import PieceFace from '#lib/features/open-table/PieceFace.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { makerTable } from './draft.svelte.ts';
	import FaceFields from './FaceFields.svelte';

	/** One card of a deck, or one thing in a bag: what is on it, and how many copies there are. */
	interface Props {
		piece: DraftPiece;
		kind: PieceKind;
		/** The last card of a deck stays, as a piece is always something. */
		last: boolean;
		onDelete: () => void;
	}
	let { piece, kind, last, onDelete }: Props = $props();

	const shape = $derived(kind.item?.shape ?? piece.shape);
	/** A deck's cards share one back, set on the deck. */
	const twoSided = $derived(shape !== 'card' && hasBack(shape));
	let picked = $state<'front' | 'back'>('front');
	const side = $derived(twoSided ? picked : 'front');
	const face = $derived(kind.sides[side]);

	const change = (next: Partial<PieceKind>, field?: string) =>
		makerTable.changePiece(piece.key, (one) => withKind(one, kind.id, next), field);
	function setFace(next: Face, field: string) {
		const sides = { ...kind.sides, [side]: next };
		const item =
			kind.item && makerTable.inItsShape(kind.item, { ...kind.item, pile: [sides] as const });
		change({ sides, ...(item ? { item } : {}) }, `${kind.id} ${side} ${field}`);
	}
</script>

<div class="one" data-testid="table-maker-held">
	<span
		class="pic"
		style:aspect-ratio={makerTable.wideness({
			shape,
			size: kind.item ? kind.item.size : piece.size,
			pile: [kind.sides]
		})}
		><PieceFace
			piece={{
				shape,
				face,
				square: kind.item ? kind.item.square : piece.square,
				die: kind.item?.die,
				counter: kind.item?.counter,
				clock: kind.item?.clock
			}}
		/></span
	>
	{#if twoSided}
		<Select
			label={t('table-maker.side')}
			hideLabel
			value={picked}
			options={[
				{ value: 'front', label: t('table-maker.front') },
				{ value: 'back', label: t('table-maker.back') }
			]}
			onChange={(next) => (picked = next)}
		/>
	{/if}
	<FaceFields {face} onChange={setFace} testid="table-maker-held-words" />
	<div class="line">
		<NumberSelect
			label={t('table-maker.copies')}
			value={kind.copies}
			min={1}
			max={mostCopies(piece, kind)}
			onchange={(copies) => change({ copies })}
			testid="table-maker-copies"
		/>
		<DeleteButton
			label={t('table-maker.delete', {
				name: kind.sides.front.words || t(`open-table.shape.${shape}`)
			})}
			disabled={last}
			onclick={onDelete}
		/>
	</div>
</div>

<style>
	.one {
		display: grid;
		align-content: start;
		gap: var(--space-4);
		padding: var(--space-4);
	}
	.pic {
		width: min(100%, 14rem);
		justify-self: center;
		--piece-width: 14rem;
	}
	.line {
		display: flex;
		align-items: end;
		justify-content: space-between;
		gap: var(--space-3);
	}
</style>

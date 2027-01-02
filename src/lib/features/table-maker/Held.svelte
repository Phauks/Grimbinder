<script lang="ts">
	import PieceFace from '#lib/features/open-table/PieceFace.svelte';
	import { heldCount, kindsIn, type DraftPiece } from '#lib/core/open-table/table-draft.ts';
	import { MAX_PILE } from '#lib/core/open-table/pieces.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import { makerTable } from './draft.svelte.ts';
	import { heldPage } from './held-address.ts';

	/** The cards of a deck, or what is in a bag, each once with its copies; one opens its page. */
	interface Props {
		piece: DraftPiece;
		/** Its place in the table's file, which its page's address names. */
		at: number;
		/** Adds one, and opens it. */
		onAdd: () => void;
	}
	let { piece, at, onAdd }: Props = $props();

	const kinds = $derived(kindsIn(piece));
	/** Three rows of them, the last place for how many more there are, which Edit shows. */
	const MOST = 10;
	const shownKinds = $derived(kinds.length > MOST ? MOST - 1 : MOST);
	const bag = $derived(piece.shape === 'bag');
</script>

<section>
	<div class="line">
		<h3>
			{t(
				bag ? 'table-maker.inBag' : `table-maker.pile.${piece.shape === 'token' ? 'token' : 'card'}`
			)}
		</h3>
		<Button variant="quiet" icon="edit" href={heldPage(at)} data-testid="table-maker-edit-held"
			>{t(
				bag
					? 'table-maker.editBag'
					: piece.shape === 'token'
						? 'table-maker.editTokens'
						: 'table-maker.editCards'
			)}</Button
		>
	</div>
	<div class="faces">
		{#each kinds.slice(0, shownKinds) as { id, sides, item, copies }, kind (id)}
			{@const shown = item ?? { shape: piece.shape, size: piece.size, square: piece.square }}
			<a
				class="thumb"
				href={heldPage(at, kind)}
				aria-label={sides.front.words || t(`open-table.shape.${shown.shape}`)}
			>
				<span class="pic" style:aspect-ratio={makerTable.wideness({ ...shown, pile: [sides] })}
					><PieceFace piece={{ ...shown, face: sides.front }} /></span
				>
				<span class="n"><CountBadge count={copies} times /></span>
			</a>
		{/each}
		{#if kinds.length > shownKinds}
			<a class="thumb" href={heldPage(at)}>
				<span class="pic plus" style:aspect-ratio={makerTable.wideness(piece)}
					>{t('table-maker.more', { count: kinds.length - shownKinds })}</span
				>
			</a>
		{/if}
		<button
			type="button"
			class="thumb"
			aria-label={t(
				bag || piece.shape === 'token' ? 'table-maker.addToken' : 'table-maker.addCard'
			)}
			disabled={heldCount(piece) >= MAX_PILE}
			onclick={onAdd}
			data-testid="table-maker-add-held"
		>
			<span class="pic plus" style:aspect-ratio={bag ? 1 : makerTable.wideness(piece)}
				><Icon name="add" /></span
			>
		</button>
	</div>
</section>

<style>
	.line {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		min-height: var(--tap-target);
	}
	h3 {
		margin: 0;
		font-size: 1rem;
	}
	.faces {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(4.4rem, 1fr));
		align-items: end;
		gap: var(--space-2);
		margin-top: var(--space-2);
	}
	.thumb {
		position: relative;
		padding: 0;
		border: 0;
		border-radius: 0.4rem;
		background: none;
		color: inherit;
		cursor: pointer;
	}
	.thumb:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.pic {
		display: block;
		--piece-width: 4.6rem;
	}
	.n {
		position: absolute;
		inset-inline-end: -0.2rem;
		inset-block-end: -0.2rem;
	}
	.plus {
		display: grid;
		place-items: center;
		border: 1px dashed var(--border); /* px-ok: hairline */
		border-radius: 0.4rem;
		color: var(--on-surface-muted);
	}
</style>

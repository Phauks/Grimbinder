<script lang="ts">
	import type { TakeTo } from '#lib/core/open-table/acts.ts';
	import { canHold, type OwnPiece } from '#lib/core/open-table/pieces.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { canRead } from '#lib/core/open-table/readable.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import PieceFace from './PieceFace.svelte';
	import { cornersOf, ratioOf } from './piece-look.ts';
	import { pieceName } from './piece-words.ts';

	/** Everything in a pile or a bag, for the one person who looked inside, to take one out. */
	interface Props {
		title: string;
		pieces: readonly OwnPiece[] | undefined;
		disabled: boolean;
		/** Whether one can be put on the table: not the only one of a pile, which is there already. */
		canPutOut: boolean;
		onpick: (at: number, to: TakeTo) => void;
		/** Opens one up close. */
		onread: (id: string) => void;
		onclose: () => void;
	}
	let { title, pieces, disabled, canPutOut, onpick, onread, onclose }: Props = $props();

	let chosen = $state<string>();
	const piece = $derived(pieces?.find(({ id }) => id === chosen));
	const single = $derived(!!piece && canHold(piece.shape) && (piece.count ?? 1) === 1);

	function pick(to: TakeTo) {
		if (piece) onpick(Number(piece.id), to);
		// What is left has moved up, so the next one is chosen anew.
		chosen = undefined;
	}
</script>

<BottomSheet
	bind:open={() => !!pieces, (open) => !open && onclose()}
	{title}
	description={t('open-table.lookText')}
>
	<div class="look" data-testid="open-table-look">
		<ul {@attach moreGlow}>
			{#each pieces ?? [] as one (one.id)}
				<li>
					<button
						type="button"
						data-shape={cornersOf(one)}
						style:aspect-ratio={ratioOf(one)}
						aria-pressed={chosen === one.id}
						aria-label={pieceName(one)}
						onclick={() => (chosen = one.id)}><PieceFace piece={one} /></button
					>
				</li>
			{/each}
		</ul>
		<div class="actions">
			<Button icon="add" disabled={disabled || !piece || !canPutOut} onclick={() => pick('table')}
				>{t('open-table.toTable')}</Button
			>
			<Button icon="takeInHand" disabled={disabled || !single} onclick={() => pick('hand')}
				>{t('open-table.toHand')}</Button
			>
			<Button
				icon="search"
				disabled={!piece || !canRead(piece)}
				onclick={() => piece && onread(piece.id)}>{t('open-table.readIt')}</Button
			>
		</div>
	</div>
</BottomSheet>

<style>
	.look {
		display: grid;
		gap: var(--space-3);
	}
	ul {
		--piece-width: 3.5rem;
		display: grid;
		grid-template-columns: repeat(auto-fill, var(--piece-width));
		justify-content: center;
		align-items: center;
		gap: var(--space-2);
		max-height: 50dvh;
		margin: 0;
		/* Room for the ring round the chosen one. */
		padding: var(--space-1);
		overflow-y: auto;
		list-style: none;
	}
	button {
		display: block;
		width: var(--piece-width);
		min-height: 0;
		padding: 0;
		border: 0;
		border-radius: calc(var(--piece-width) * 0.08);
		background: none;
		font: inherit;
	}
	button[data-shape='token'] {
		border-radius: 50%;
	}
	button[aria-pressed='true'] {
		outline: calc(0.2 * var(--u)) solid var(--accent);
	}
	.actions {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-2);
	}
	.actions > :global(:last-child) {
		grid-column: 1 / -1;
	}
</style>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { OwnPiece, ShownPiece } from '#lib/core/open-table/pieces.ts';
	import { canRead } from '#lib/core/open-table/readable.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import PieceFace from './PieceFace.svelte';
	import { ratioOf, tableRoomOf } from './piece-look.ts';
	import { pieceName } from './piece-words.ts';
	import { reportPicture } from './report-picture.ts';

	/**
	 * The chosen piece over what can be done with it: its name and a line about it, Report for a
	 * picture somebody brought to the table, and how it looks beside what its maker wrote about
	 * it. Its front is pressed to read it up close.
	 */
	interface Props {
		piece: ShownPiece | OwnPiece;
		/** Its name is the sheet's title already. */
		titled: boolean;
		about: string;
		onread: () => void;
		end?: Snippet;
	}
	let { piece, titled, about, onread, end }: Props = $props();
	const roomCode = tableRoomOf();
	const readable = $derived(canRead(piece));
</script>

<div class="top">
	<div class="about">
		{#if !titled}<h2>{pieceName(piece)}</h2>{/if}
		<p>{about}</p>
	</div>
	<IconButton
		icon="report"
		label={t('reports.content')}
		disabled={!piece.face.picture}
		onclick={() => reportPicture(roomCode(), piece)}
	/>
	{@render end?.()}
</div>
<div class="read">
	<button
		type="button"
		class="thumb"
		aria-label={t('open-table.read', { name: pieceName(piece) })}
		disabled={!readable}
		style:--ratio={ratioOf(piece)}
		onclick={onread}
		><PieceFace {piece} />{#if readable}<span class="mark"><Icon name="search" /></span
			>{/if}</button
	>
	{#if piece.face.about}<p class="note">{piece.face.about}</p>{/if}
</div>

<style>
	.top {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}
	.read {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-3);
	}
	.note {
		flex: 1 1 8rem;
		white-space: pre-line;
		color: var(--on-surface);
	}
	.mark {
		position: absolute;
		right: var(--space-1);
		bottom: var(--space-1);
		display: grid;
		padding: var(--space-1);
		border-radius: 50%;
		background: var(--surface);
		color: var(--on-surface);
		font-size: 1.1rem;
	}
	.thumb {
		--piece-width: min(12rem, 15rem * var(--ratio));
		position: relative;
		padding: 0;
		border: 0;
		background: none;
		font: inherit;
		flex: none;
		width: var(--piece-width);
		min-height: 0;
		aspect-ratio: var(--ratio);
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
</style>

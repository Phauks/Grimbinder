<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { OwnPiece, ShownPiece } from '#lib/core/open-table/pieces.ts';
	import PieceFace from './PieceFace.svelte';
	import { roomTablePicturePath } from '#lib/core/sync/room-table.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { ratioOf, tableRoomOf } from './piece-look.ts';
	import { pieceName } from './piece-words.ts';

	/**
	 * The chosen piece over what can be done with it: how it looks, its name and a line about it,
	 * and Report for a picture somebody brought to the table.
	 */
	interface Props {
		piece: ShownPiece | OwnPiece;
		/** Its name is the sheet's title already. */
		titled: boolean;
		about: string;
		end?: Snippet;
	}
	let { piece, titled, about, end }: Props = $props();
	const roomCode = tableRoomOf();

	function report() {
		const code = roomCode();
		const { picture } = piece.face;
		if (!code || !picture) return;
		reportDialog.show({
			kind: 'removal',
			title: t('open-table.reportTitle', { name: pieceName(piece) }),
			// The picture itself, for as long as the table is there.
			details: [
				t('reports.about.room', { code }),
				location.origin + roomTablePicturePath(code, picture.file)
			].join('\n'),
			about: { kind: 'game', id: code }
		});
	}
</script>

<div class="top">
	<span class="thumb" data-shape={piece.shape} style:--ratio={ratioOf(piece)}
		><PieceFace {piece} /></span
	>
	<div class="about">
		{#if !titled}<h2>{pieceName(piece)}</h2>{/if}
		<p>{about}</p>
	</div>
	<IconButton
		icon="report"
		label={t('reports.content')}
		disabled={!piece.face.picture}
		onclick={report}
	/>
	{@render end?.()}
</div>

<style>
	.top {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}
	.thumb {
		--piece-width: min(4rem, 5.6rem * var(--ratio));
		flex: none;
		width: var(--piece-width);
		aspect-ratio: var(--ratio);
	}
	.thumb[data-shape='board'] {
		--piece-width: min(7rem, 5.6rem * var(--ratio));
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

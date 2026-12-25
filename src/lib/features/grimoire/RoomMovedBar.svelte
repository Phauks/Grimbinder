<script lang="ts">
	import type { CharacterLookup, Game } from '#lib/core/model/index.ts';
	import SeatBadge from '#lib/features/board/SeatBadge.svelte';
	import Sentence from '#lib/features/characters/Sentence.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BankAsk from './BankAsk.svelte';
	import type { RoomMoves } from './room-moves.svelte.ts';

	/**
	 * Over the bank's strip after a couch, chair or table is dragged on the board (Trevor,
	 * 2026-12-25, option A): it moved in this game only, with Undo, Save to room, which keeps it
	 * for the next games, and Done.
	 */
	interface Props {
		moves: RoomMoves;
		game: Game;
		characters: CharacterLookup;
	}

	let { moves, game, characters }: Props = $props();

	function save() {
		const name = moves.save();
		if (name) toast(t('room.moved.saved', { name }));
	}
</script>

<BankAsk label={t('room.map.title')} testid="room-moved" onCancel={() => moves.done()}>
	{#snippet question()}<Sentence text={moves.last?.text ?? ''}
			>{#snippet fill()}<SeatBadge
					{game}
					{characters}
					seatId={moves.last?.seatId}
					interactive={false}
				/>{/snippet}</Sentence
		>{/snippet}
	<span class="act"
		><Button variant="quiet" icon="undo" onclick={() => moves.undo()}>{t('common.undo')}</Button
		></span
	>
	<span class="act"
		><Button variant="quiet" icon="save" onclick={save}>{t('room.moved.save')}</Button></span
	>
	<span class="act"
		><Button variant="quiet" onclick={() => moves.done()}>{t('room.map.done')}</Button></span
	>
</BankAsk>

<style>
	.act {
		display: grid;
		min-width: 0;
	}
	.act:last-child {
		margin-inline-start: auto;
	}
	/* On a phone's strip the words alone, on one line. */
	@container bank-ask (width < 24rem) {
		.act :global(.icon) {
			display: none;
		}
		.act :global(.button) {
			padding-inline: var(--space-2);
			white-space: nowrap;
		}
	}
</style>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { TableView } from '#lib/core/elections/game.ts';
	import type { ElectionRules } from '#lib/core/elections/rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import SeatRing, { type SeatMark } from '#lib/ui/seating/SeatRing.svelte';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import SeatCamera from '#lib/features/voice/SeatCamera.svelte';
	import ElectionTracks from './ElectionTracks.svelte';

	/**
	 * An election game's board: the seats round the ring, each marked with its office, its vote
	 * and its quest card played, and the tracks in the middle (Trevor, 2026-12-18, picked "A: on the board"). On a
	 * phone the ring has no room in its middle, so the tracks sit under it and the board scrolls.
	 * Everyone sees the same board: a player's phone, a shared device and a Public Town alike.
	 */
	interface Props {
		rules: ElectionRules;
		table: TableView;
		/** On a phone (no room for the pane beside): the tracks go under the ring. */
		phone: boolean;
		/** With the pane under it (an upright tablet): the board fits the room above the pane. */
		under?: boolean;
		/** The board's corner: the game's name and round. */
		corner: Snippet;
		/** The board's top bar: the way back and the game's own buttons. */
		toolbar: Snippet;
	}

	let { rules, table, phone, under = false, corner, toolbar }: Props = $props();

	// The room's call puts everyone's face on their seat (Trevor, 2026-12-22: video and audio for
	// all games); the seats grow to make room for them only while there is a call to show.
	const gameCall = gameCallOf();
	const faces = $derived(!!gameCall?.call?.on && gameCall.onSeats.size > 0);

	function marksOf(seat: number): SeatMark[] {
		const marks: SeatMark[] = [];
		if (table.phase === 'over') return marks;
		if (seat === table.leader) marks.push({ text: rules.election.words.leader, kind: 'now' });
		if (table.nominated.includes(seat))
			marks.push({
				text:
					table.phase === 'vote'
						? `${rules.election.words.partner}?`
						: rules.election.words.partner,
				kind: 'now'
			});
		if (table.termLimited.includes(seat))
			marks.push({ text: t('elections.mark.lastTerm'), kind: 'off' });
		if (table.phase === 'vote' && !table.dead[seat])
			marks.push(
				table.voted[seat]
					? { text: t('elections.mark.voted'), kind: 'done' }
					: { text: t('elections.mark.voting') }
			);
		if (table.phase === 'quest' && table.nominated.includes(seat))
			marks.push(
				table.played[seat]
					? { text: t('elections.mark.played'), kind: 'done' }
					: { text: t('elections.mark.playing') }
			);
		return marks;
	}
</script>

{#snippet seatFace(seat: number, covers: boolean)}<SeatCamera
		seatId={String(seat)}
		{covers}
	/>{/snippet}

<div
	class="board"
	data-phone={phone || undefined}
	data-under={under || undefined}
	data-testid="election-board"
>
	<header class="toolbar">{@render toolbar()}</header>
	<div class="ring">
		<SeatRing
			seats={table.names.map((name, seat) => ({
				name,
				dead: table.dead[seat],
				marks: marksOf(seat),
				acting: table.waitingOn.includes(seat)
			}))}
			face={faces ? seatFace : undefined}
			testid="election-seat"
		>
			{#if !phone}<div class="centre"><ElectionTracks {rules} {table} /></div>{/if}
		</SeatRing>
		{#if !phone}<div class="corner">{@render corner()}</div>{/if}
	</div>
	{#if phone}
		<div class="corner static">{@render corner()}</div>
		<div class="below"><ElectionTracks {rules} {table} /></div>
	{/if}
</div>

<style>
	.board {
		position: relative;
		display: flex;
		flex-direction: column;
		height: 100%;
		min-height: 100dvh;
		padding: var(--space-2);
		box-sizing: border-box;
	}
	.board[data-phone],
	.board[data-under] {
		min-height: 0;
	}
	.toolbar {
		display: flex;
		gap: var(--space-2);
		align-items: center;
	}
	.ring {
		position: relative;
		flex: 1;
		min-height: 22rem;
	}
	.board[data-phone] .ring {
		flex: none;
		height: calc(100vw + 1rem);
	}
	.centre {
		width: 100%;
		max-width: 34rem;
	}
	.below {
		padding: var(--space-2) var(--space-1) var(--space-4);
	}
	.corner {
		position: absolute;
		left: 0;
		bottom: 0;
		display: flex;
		flex-direction: column;
		font-size: 0.8rem;
		line-height: calc(1.35 * var(--line-spacing));
		color: var(--on-surface-muted);
	}
	.corner.static {
		position: static;
		padding: 0 var(--space-2);
	}
</style>

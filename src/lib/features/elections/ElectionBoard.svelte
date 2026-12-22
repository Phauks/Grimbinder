<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { TableView } from '#lib/core/elections/game.ts';
	import type { ElectionRules } from '#lib/core/elections/rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import SeatDisc from '#lib/ui/seating/SeatDisc.svelte';
	import { DEFAULT_SEAT_LAYOUT, seatPoints } from '#lib/ui/seating/seat-layout.ts';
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

	let width = $state(0);
	let height = $state(0);
	const ids = $derived(table.names.map((_, i) => `seat-${i}`));
	const points = $derived(
		seatPoints(ids, DEFAULT_SEAT_LAYOUT, { width: width || 1, height: height || 1 })
	);
	// A seat's token: big enough to tap, and smaller on a crowded or small ring.
	const disc = $derived(
		Math.max(44, Math.min(width, height) * (table.names.length > 8 ? 0.11 : phone ? 0.16 : 0.13))
	);

	function marksOf(seat: number): { text: string; kind?: 'office' | 'off' | 'done' }[] {
		const marks: { text: string; kind?: 'office' | 'off' | 'done' }[] = [];
		if (table.phase === 'over') return marks;
		if (seat === table.leader) marks.push({ text: rules.words.leader, kind: 'office' });
		if (table.nominated.includes(seat))
			marks.push({
				text: table.phase === 'vote' ? `${rules.words.partner}?` : rules.words.partner,
				kind: 'office'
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

<div
	class="board"
	data-phone={phone || undefined}
	data-under={under || undefined}
	data-testid="election-board"
>
	<header class="toolbar">{@render toolbar()}</header>
	<div class="ring" bind:clientWidth={width} bind:clientHeight={height}>
		{#each table.names as name, seat (seat)}
			<div
				class="seat"
				style:left="{points[seat]?.x}%"
				style:top="{points[seat]?.y}%"
				data-testid="election-seat-{seat}"
				data-acting={table.waitingOn.includes(seat) || undefined}
			>
				<SeatDisc size={disc} {name} number={seat + 1} dead={table.dead[seat]}>
					{#snippet camera(covers)}<SeatCamera seatId={String(seat)} {covers} />{/snippet}
				</SeatDisc>
				<span class="marks">
					{#each marksOf(seat) as mark (mark.text)}
						<span class="mark" data-kind={mark.kind}
							>{#if mark.kind === 'done'}<Icon name="check" />{/if}{mark.text}</span
						>
					{/each}
				</span>
			</div>
		{/each}
		{#if !phone}
			<div class="centre"><ElectionTracks {rules} {table} /></div>
			<div class="corner">{@render corner()}</div>
		{/if}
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
	.seat {
		position: absolute;
		transform: translate(-50%, -50%);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.2rem;
	}
	.marks {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.2rem;
		min-height: 1.3rem;
		max-width: 9rem;
	}
	.mark {
		display: inline-flex;
		align-items: center;
		gap: 0.15em;
		font-size: 0.72rem;
		padding: 0.05em 0.5em;
		border-radius: var(--radius-full);
		background: var(--surface-raised);
		box-shadow: var(--button-ring);
		white-space: nowrap;
		--icon-size: 1em;
	}
	.mark[data-kind='office'] {
		background: var(--accent);
		color: var(--on-accent);
	}
	.mark[data-kind='off'] {
		opacity: 0.7;
		font-style: italic;
	}
	.centre {
		position: absolute;
		left: 50%;
		top: 50%;
		transform: translate(-50%, -50%);
		width: 46%;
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
		line-height: 1.35;
		color: var(--on-surface-muted);
	}
	.corner.static {
		position: static;
		padding: 0 var(--space-2);
	}
</style>

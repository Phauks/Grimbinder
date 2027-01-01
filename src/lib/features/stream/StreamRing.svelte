<script lang="ts">
	import { parsePlayersPhase } from '#lib/core/rules/game-phase.ts';
	import type { ShownStream } from '#lib/core/stream/stream-view.ts';
	import ElectionTracks from '#lib/features/elections/ElectionTracks.svelte';
	import VoteOnBoard from '#lib/features/nomination-vote/VoteOnBoard.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import DeadBadge from '#lib/ui/seating/DeadBadge.svelte';
	import {
		DEFAULT_SEAT_LAYOUT,
		keepInside,
		parseSeatLayout,
		seatPoints
	} from '#lib/ui/seating/seat-layout.ts';
	import ChatShare from './ChatShare.svelte';
	import StreamFace from './StreamFace.svelte';
	import { officeOf, rulesOf, type Shown } from './stream-people.ts';

	/**
	 * Round the table (Trevor, 2026-12-23, option A): everyone in their seat, as the board has
	 * them. The middle holds the vote, an election game's tracks, the town asleep, or whoever is
	 * talking, large.
	 */
	interface Props {
		view: ShownStream;
		seats: readonly (Shown & { seat: ShownStream['seats'][number] })[];
		storyteller?: Shown;
		speaking: readonly string[];
	}
	let { view, seats, storyteller, speaking }: Props = $props();

	let width = $state(0);
	let height = $state(0);
	const board = $derived({ width, height });
	/** Fewer people get larger faces, and a big table still leaves the middle clear. */
	const size = $derived(height * Math.min(0.21, 2.35 / Math.max(seats.length, 1)));
	const layout = $derived(
		view.board?.layout ? parseSeatLayout(view.board.layout) : DEFAULT_SEAT_LAYOUT
	);
	const points = $derived(
		width
			? keepInside(
					seatPoints(
						seats.map((s) => s.key),
						layout,
						board
					),
					board,
					size / 2
				)
			: []
	);
	/** On screen, not the ring's edge: the name under each face. */
	const heard = $derived(new Set(speaking));
	const isTalking = (one: Shown) => one.speaker !== undefined && heard.has(one.speaker);

	/** Whoever talks last stays in the middle through a pause, until someone else does. */
	let last = $state<string>();
	$effect(() => {
		// A new day starts with nobody in the middle.
		if (!view.call) last = undefined;
		else if (speaking.length && !(last && heard.has(last))) last = speaking[0];
	});
	const talker = $derived(
		last === undefined ? undefined : [...seats, storyteller].find((one) => one?.speaker === last)
	);

	const rules = $derived(rulesOf(view));
	/** Setup has nothing to say in the middle; the night does, whatever the board's own words. */
	const asleep = $derived(view.asleep || parsePlayersPhase(view.board?.now)?.kind === 'night');
</script>

<div class="ring" bind:clientWidth={width} bind:clientHeight={height} data-testid="stream-ring">
	{#each seats as one, i (one.key)}
		{@const at = points[i]}
		{@const office = officeOf(view, i)}
		{#if at}<div
				class="seat"
				style:left="{at.x}%"
				style:top="{at.y}%"
				style:--size="{size}px"
				data-speaking={isTalking(one) || undefined}
				data-dead={one.seat.dead || undefined}
				data-testid="stream-seat"
			>
				<span class="disc"><StreamFace face={one} /></span>
				{#if one.seat.dead}<span class="badge"
						><DeadBadge
							vote={view.party ? undefined : one.seat.ghostVote === 'used' ? 'used' : 'unused'}
						/></span
					>{/if}
				<span class="chat"><ChatShare chat={view.chat} seatId={one.key} /></span>
				<span class="name">{one.name}</span>
				{#if office}<span class="office">{office}</span>{/if}
			</div>{/if}
	{/each}
	{#if width}
		{#if view.vote}
			<div class="votes">
				<VoteOnBoard
					vote={view.vote}
					seats={seats.map((s) => ({
						seatId: s.key,
						name: s.name,
						dead: s.seat.dead,
						notInPlay: s.seat.notInPlay
					}))}
					{points}
					{size}
					{board}
					pair
				/>
			</div>
		{:else if asleep}
			<div class="middle asleep">
				<Icon name="night" /><span>{t('stream.page.asleep')}</span>
			</div>
		{:else if view.election && rules}
			<div class="middle tracks">
				<ElectionTracks {rules} table={view.election} players={seats.length} />
			</div>
		{:else if talker}
			<div class="middle talker" data-speaking={isTalking(talker) || undefined}>
				<span class="big"><StreamFace face={talker} /></span>
				<span class="name">{talker.name}</span>
			</div>
		{/if}
	{/if}
</div>

<style>
	.ring {
		position: absolute;
		inset: calc(2.2 * var(--v)) calc(10.5 * var(--v)) calc(3.2 * var(--v));
	}
	.seat {
		position: absolute;
		translate: -50% -50%;
		inline-size: var(--size);
		block-size: var(--size);
	}
	.disc {
		display: block;
		block-size: 100%;
		border-radius: 50%;
		box-shadow: 0 0 0 calc(0.18 * var(--v)) var(--surface);
	}
	[data-dead] .disc :global(:is(img, video, .plain)) {
		filter: grayscale(0.85) brightness(0.5);
	}
	[data-speaking] > :is(.disc, .big) {
		box-shadow: 0 0 0 calc(0.42 * var(--v)) var(--call-speaking);
	}
	.name {
		position: absolute;
		inset-block-start: 88%;
		inset-inline-start: 50%;
		translate: -50% 0;
		z-index: var(--z-above);
		max-inline-size: calc(16 * var(--v));
		overflow: hidden;
		padding: 0.1em 0.7em 0.16em;
		border-radius: var(--radius-full);
		background: var(--surface-raised);
		box-shadow: 0 0 0 calc(0.08 * var(--v)) var(--border);
		font-family: var(--font-player);
		font-weight: 600;
		line-height: calc(1.25 * var(--line-spacing));
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.badge {
		position: absolute;
		inset-inline-start: -4%;
		inset-block-start: 2%;
		z-index: var(--z-above);
		--badge-size: calc(var(--size) * 0.34);
	}
	.office {
		position: absolute;
		inset: -6% auto auto 50%;
		translate: -50% 0;
		z-index: var(--z-above);
		padding: 0.05em 0.7em 0.1em;
		border-radius: var(--radius-full);
		background: var(--accent);
		color: var(--on-accent);
		font-weight: 700;
		line-height: calc(1.3 * var(--line-spacing));
		white-space: nowrap;
	}
	.chat {
		position: absolute;
		inset-inline-start: 86%;
		inset-block-start: 14%;
		translate: -50% -50%;
		z-index: var(--z-above);
	}
	.votes {
		position: absolute;
		inset: 0;
		--u: calc(1.45 * var(--v));
	}
	.middle {
		position: absolute;
		inset: 50% auto auto 50%;
		translate: -50% -50%;
		display: grid;
		justify-items: center;
	}
	.big {
		display: block;
		inline-size: calc(24 * var(--v));
		aspect-ratio: 4 / 3;
		border-radius: calc(1.2 * var(--v));
	}
	.talker .name {
		position: static;
		translate: 0 -50%;
		font-size: calc(2.1 * var(--v));
	}
	.asleep {
		gap: calc(1 * var(--v));
		color: var(--on-surface-muted);
		font-family: var(--font-heading);
		font-size: calc(2.2 * var(--v));
		--icon-size: calc(7 * var(--v));
	}
	.tracks {
		justify-items: stretch;
		inline-size: calc(30 * var(--v));
	}
</style>

<script lang="ts">
	import type { ShownStream } from '#lib/core/stream/stream-view.ts';
	import { handCounted } from '#lib/core/sync/room-nomination-vote.ts';
	import ElectionTracks from '#lib/features/elections/ElectionTracks.svelte';
	import { votesShown } from '#lib/features/nomination-vote/vote-clock.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import DeadBadge from '#lib/ui/seating/DeadBadge.svelte';
	import ChatShare from './ChatShare.svelte';
	import StreamFace from './StreamFace.svelte';
	import { officeOf, rulesOf, type Shown } from './stream-people.ts';
	import { withNow } from './stream-rows.ts';

	/**
	 * Faces in rows (Trevor, 2026-12-23, option B): everyone as large as the page allows, in
	 * seating order with the Storyteller last, and one tile that says what is happening now.
	 */
	interface Props {
		view: ShownStream;
		seats: readonly (Shown & { seat: ShownStream['seats'][number] })[];
		storyteller?: Shown;
		speaking: readonly string[];
	}
	let { view, seats, storyteller, speaking }: Props = $props();
	const rules = $derived(rulesOf(view));
	const faces = $derived<readonly Shown[]>(storyteller ? [...seats, storyteller] : seats);
	const grid = $derived(withNow(faces.length, rules ? 2 : 1));
	const heard = $derived(new Set(speaking));
	const isTalking = (one: Shown) => one.speaker !== undefined && heard.has(one.speaker);

	const vote = $derived(view.vote);
	const nameOf = (seatId: string | undefined) => seats.find((s) => s.key === seatId)?.name ?? '';
	const up = $derived(new Set(vote?.hands));
	const votes = $derived(vote ? votesShown(vote) : 0);
	/** What a seat's corner says of the vote: nominated, or a hand up and whether it is counted. */
	function markOf(seatId: string): { icon: IconSlot; counted: boolean } | undefined {
		if (!vote) return undefined;
		if (seatId === vote.nominee) return { icon: 'nominated', counted: true };
		return up.has(seatId) ? { icon: 'vote', counted: handCounted(vote, seatId) } : undefined;
	}
	/** Whoever talks last stays named through a pause. */
	let last = $state<string>();
	$effect(() => {
		// A new day starts with nobody in the middle.
		if (!view.call) last = undefined;
		else if (speaking.length && !(last && heard.has(last))) last = speaking[0];
	});
	const talker = $derived(last ? faces.find((one) => one.speaker === last) : undefined);
</script>

<div class="rows" style:--columns={grid.columns} style:--rows={grid.rows} data-testid="stream-rows">
	{#each faces as one, i (one.key)}
		{@const office = one.seat && officeOf(view, i)}
		{@const mark = one.seat && vote ? markOf(one.key) : undefined}
		<div
			class="tile"
			data-speaking={isTalking(one) || undefined}
			data-dead={one.seat?.dead || undefined}
			data-testid="stream-seat"
		>
			<span class="face"><StreamFace face={one} /></span>
			<span class="name">{one.name}</span>
			<span class="chat"><ChatShare chat={view.chat} seatId={one.key} /></span>
			{#if one.key === 'storyteller' && one.speaker}<span class="office teller"
					>{t('voice.call.storyteller')}</span
				>{/if}
			{#if one.seat?.dead}<span class="badge"
					><DeadBadge
						vote={view.party ? undefined : one.seat.ghostVote === 'used' ? 'used' : 'unused'}
					/></span
				>{/if}
			{#if office}<span class="office">{office}</span>{/if}
			{#if mark}<span class="mark" data-counted={mark.counted || undefined}
					><Icon name={mark.icon} weight="fill" /></span
				>{/if}
		</div>
	{/each}
	<!-- Everything left of the last row. -->
	<div class="now" style:grid-column="{grid.now} / -1" data-testid="stream-now">
		{#if vote}
			<span class="line">{t('stream.page.nominates', { name: nameOf(vote.nominator) })}</span>
			<span class="who">{nameOf(vote.nominee)}</span>
			<span class="count"
				>{vote.needed === undefined || vote.hidden
					? t('stream.page.votes', { count: votes })
					: t('stream.page.votesOf', { count: votes, needed: vote.needed })}</span
			>
		{:else if view.asleep}
			<Icon name="night" /><span class="line">{t('stream.page.asleep')}</span>
		{:else if view.election && rules}
			<ElectionTracks {rules} table={view.election} players={seats.length} beside />
		{:else if talker}
			<span class="line">{t('stream.page.talking')}</span><span class="who">{talker.name}</span>
		{/if}
	</div>
</div>

<style>
	.rows {
		position: absolute;
		inset: calc(7 * var(--v)) calc(2.4 * var(--v)) calc(1.6 * var(--v));
		display: grid;
		grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
		grid-template-rows: repeat(var(--rows), minmax(0, 1fr));
		gap: calc(0.8 * var(--v));
	}
	.tile {
		position: relative;
		border-radius: calc(0.9 * var(--v));
	}
	.face {
		position: absolute;
		inset: 0;
		border-radius: inherit;
	}
	[data-dead] .face :global(:is(img, video, .plain)) {
		filter: grayscale(0.85) brightness(0.5);
	}
	[data-speaking] .face {
		box-shadow: 0 0 0 calc(0.42 * var(--v)) var(--call-speaking);
	}
	.name {
		position: absolute;
		inset: auto auto calc(0.6 * var(--v)) calc(0.6 * var(--v));
		max-inline-size: calc(100% - 1.2 * var(--v));
		box-sizing: border-box;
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
	.chat {
		position: absolute;
		inset: auto calc(0.6 * var(--v)) calc(0.6 * var(--v)) auto;
	}
	.badge {
		position: absolute;
		inset: calc(0.6 * var(--v)) auto auto calc(0.6 * var(--v));
		--badge-size: calc(3.6 * var(--v));
	}
	.office {
		position: absolute;
		inset: calc(0.6 * var(--v)) calc(0.6 * var(--v)) auto auto;
		padding: 0.05em 0.7em 0.1em;
		border-radius: var(--radius-full);
		background: var(--accent);
		color: var(--on-accent);
		font-weight: 700;
	}
	.teller {
		background: var(--surface-raised);
		color: var(--heading);
	}
	.mark {
		position: absolute;
		inset: calc(0.6 * var(--v)) calc(0.6 * var(--v)) auto auto;
		display: grid;
		place-items: center;
		inline-size: calc(3.6 * var(--v));
		block-size: calc(3.6 * var(--v));
		border-radius: 50%;
		background: var(--surface);
		--icon-size: calc(2.4 * var(--v));
	}
	.mark[data-counted] {
		background: var(--heading);
		color: var(--surface);
	}
	.now {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: center;
		justify-items: center;
		text-align: center;
		--icon-size: calc(5 * var(--v));
	}
	.now > :global(.tracks) {
		inline-size: 100%;
		max-inline-size: calc(62 * var(--v));
	}
	.line {
		color: var(--on-surface-muted);
		font-size: calc(1.6 * var(--v));
	}
	.who {
		font-size: calc(2.8 * var(--v));
		font-weight: 700;
	}
	.count {
		color: var(--heading);
		font-size: calc(2.2 * var(--v));
		font-weight: 700;
	}
</style>

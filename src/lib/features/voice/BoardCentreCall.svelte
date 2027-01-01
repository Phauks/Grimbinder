<script lang="ts">
	import { heldOf } from '#lib/core/sync/room-voice-moderation.ts';
	import { isCo, isStoryteller, STORYTELLER } from '#lib/core/sync/room-voice.ts';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import { callFaces, facesFor, ownFace } from './call-faces.ts';
	import { callSettings } from './call-settings.svelte.ts';
	import { facesOf } from './faces-of.ts';
	import CallFaceView from './CallFaceView.svelte';
	import { clearMiddle } from './clear-middle.ts';
	import OwnFace from './OwnFace.svelte';
	import type { BoardSize, SeatPoint } from '#lib/ui/seating/seat-layout.ts';
	import { alongAt, peopleAt } from './places/where.ts';
	import { gameCallOf } from './game-call.svelte.ts';
	import { facesOnBoard, storytellerToPress } from './storyteller-face.ts';

	/**
	 * The middle of the board in the On the seats view (Trevor's pick, 2026-12-17: "A"): the
	 * Storyteller's face, who has no seat, and your own until you have one. On a player's board a
	 * press on the Storyteller asks for a private talk or writes to them, so where the game has
	 * private talks they are there with nothing arriving too (Trevor, 2026-12-24). On the Storyteller's
	 * own board, only theirs. Everyone seated is on their seat, you too (SeatCamera). Its
	 * parent is the board's own box, positioned; it moves nothing beneath it. In a private talk or a
	 * place, in any view, that instead; or a screen someone shares, for those who have it here (ScreenMiddle). Nothing without a call (a game with no room).
	 * What shows only while talking apart or sharing a screen downloads then.
	 */
	interface Props {
		/** The board's seats, which a shared screen keeps clear of. */
		points: readonly SeatPoint[];
		size: number;
		board: BoardSize;
	}
	let { points, size, board }: Props = $props();
	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);
	const shown = $derived(facesOnBoard(call));
	const runs = $derived(isStoryteller(call?.you));
	const storyteller = $derived(runs ? undefined : storytellerToPress(call));
	/** The others who run the game, here only to be seen and heard. */
	const running = $derived(
		call && shown
			? callFaces(facesOf(call), false).filter((f) => (runs ? isStoryteller : isCo)(f.id))
			: []
	);
	let asking = $state(false);
	const talk = $derived(gameCall?.privateTalk);
	const place = $derived(talk ? undefined : gameCall?.place);
	const others = $derived(
		talk?.others ?? (call && place ? peopleAt(call, place.id).filter((id) => id !== call.you) : [])
	);
	/** Who here has no seat to be on: the Storyteller. */
	const seatless = $derived(others.filter((id) => !call?.seats[id]));
	const own = $derived(call && ownFace(facesOf(call)));
	/** This device only hears where it is: it watches a talk, or was taken along into a place. */
	const listens = $derived(
		talk?.watches || (!!call?.you && !!place && alongAt(call.view, place.id).includes(call.you))
	);
	/** The faces in the middle beside a talk or a place: those with no seat, you too. */
	const around = $derived(
		call && own && shown
			? [...facesFor(facesOf(call), seatless), ...(listens || own.seatId ? [] : [own])]
			: []
	);
	let bar = $state(0);
	const clear = $derived(clearMiddle(points, size, board, bar));
</script>

{#if call && own && gameCall?.screenInMiddle}
	<div class="centre screen" style:inline-size="{clear}px">
		{#await import('./ScreenMiddle.svelte') then { default: ScreenMiddle }}
			<ScreenMiddle
				{call}
				faces={shown && storyteller ? [storyteller, ...running] : running}
				bind:bar
			/>
		{/await}
	</div>
{:else if call && own && talk && callSettings.current.talkLook === 'big'}
	{#await import('./talks/TalkStage.svelte') then { default: TalkStage }}
		<TalkStage {call} {talk} />
	{/await}
{:else if call && own && talk}
	{#await import('./talks/TalkCentre.svelte') then { default: TalkCentre }}
		<TalkCentre {call} {talk} faces={around} />
	{/await}
{:else if call && own && place}
	{#await import('./places/PlaceCentre.svelte') then { default: PlaceCentre }}
		<PlaceCentre {call} {place} {others} faces={around} />
	{/await}
{:else if call && own && shown && (storyteller || running.length || !own.seatId)}
	<div class="centre" data-testid="board-centre-call">
		{#if storyteller}
			<button
				type="button"
				class="tile"
				aria-haspopup="dialog"
				data-testid="storyteller-face"
				onclick={() => (asking = true)}
				><CallFaceView
					face={storyteller}
					speaking={call.speaking.includes(STORYTELLER)}
					{...heldOf(call.moderation, STORYTELLER)}
				/></button
			>
		{/if}
		{#each running as face (face.id)}
			<span class="tile"
				><CallFaceView
					{face}
					speaking={call.speaking.includes(face.id)}
					{...heldOf(call.moderation, face.id)}
				/></span
			>
		{/each}
		{#if !own.seatId}<span class="tile"><OwnFace {call} face={own} /></span>{/if}
	</div>
{/if}
{#if call && !runs}<LazyDialog
		load={() => import('./talks/StorytellerSheet.svelte')}
		bind:open={asking}
		soon
	/>{/if}

<style>
	.centre {
		position: absolute;
		inset-block-start: 50%;
		inset-inline-start: 50%;
		translate: -50% -50%;
		display: flex;
		gap: var(--space-1);
		z-index: var(--z-above);
		pointer-events: none;
	}
	button {
		padding: 0;
		border: 0;
		border-radius: var(--radius-md);
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	/* A quarter of the board, and never too small to tap its name; its frame's shape sets its height. */
	.tile {
		inline-size: max(calc(2 * var(--tap-target)), min(24cqmin, 24vmin));
		pointer-events: auto;
	}
</style>

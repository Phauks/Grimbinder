<script lang="ts">
	import { hasTalks } from '#lib/core/sync/room-voice-talks.ts';
	import { heldOf } from '#lib/core/sync/room-voice-moderation.ts';
	import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
	import { callFaces, facesFor, ownFace } from './call-faces.ts';
	import { callSettings } from './call-settings.svelte.ts';
	import { facesOf } from './faces-of.ts';
	import CallFaceView from './CallFaceView.svelte';
	import OwnFace from './OwnFace.svelte';
	import StorytellerSheet from './talks/StorytellerSheet.svelte';
	import TalkCentre from './talks/TalkCentre.svelte';
	import TalkStage from './talks/TalkStage.svelte';
	import { gameCallOf } from './game-call.svelte.ts';

	/**
	 * The middle of the board in the On the seats view (Trevor's pick, 2026-12-17: "A"): the
	 * Storyteller's face, who has no seat, and your own until you have one. On a player's board a
	 * press on the Storyteller asks for a private talk or writes to them, so where the game has
	 * private talks they are there with nothing arriving too (Trevor, 2026-12-24). On the Storyteller's
	 * own board, only theirs. Everyone seated is on their seat, you too (SeatCamera). Its
	 * parent is the board's own box, positioned; it moves nothing beneath it. In a private talk, in
	 * any view, the talk instead. Nothing without a call (a game with no room).
	 */
	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);
	const shown = $derived(call?.on === true && callSettings.current.view === 'seats');
	const runs = $derived(call?.you === STORYTELLER);
	const always = $derived(!runs && !call?.noStoryteller && hasTalks(call?.view?.communication));
	const storyteller = $derived(
		call &&
			(always
				? facesFor(facesOf(call), [STORYTELLER])[0]
				: callFaces(facesOf(call), false).find((face) => face.id === STORYTELLER))
	);
	let asking = $state(false);
	const talk = $derived(gameCall?.privateTalk);
	/** Who in the talk has no seat to be on: the Storyteller. */
	const seatless = $derived(talk?.others.filter((id) => !call?.seats[id]) ?? []);
	const own = $derived(call && ownFace(facesOf(call)));
</script>

{#if call && own && talk && callSettings.current.talkLook === 'big'}<TalkStage {call} {talk} />
{:else if call && own && talk}<TalkCentre
		{call}
		{talk}
		faces={shown
			? [...facesFor(facesOf(call), seatless), ...(talk.watches || own.seatId ? [] : [own])]
			: []}
	/>
{:else if call && own && shown && (storyteller || !own.seatId)}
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
		{#if !own.seatId}<span class="tile"><OwnFace {call} face={own} /></span>{/if}
	</div>
{/if}
{#if call && !runs}<StorytellerSheet bind:open={asking} />{/if}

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

<script lang="ts">
	import { heldOf } from '#lib/core/sync/room-voice-moderation.ts';
	import { TOWN } from '#lib/core/sync/room-voice.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { callFaces, YOU, type CallFace } from './call-faces.ts';
	import { facesOf } from './faces-of.ts';
	import CallControls from './CallControls.svelte';
	import CallFaceView from './CallFaceView.svelte';
	import CallRemovedState from './moderation/CallRemovedState.svelte';
	import ReportCameraButton from './moderation/ReportCameraButton.svelte';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * The call in a game (online play, Trevor 2026-12-17: "i meant actual in-game"; tiles beside
	 * the board as mocked, his pick "Build as mocked"): where this device is and how many are
	 * there, the call's controls, and a tile for each face the room sends here.
	 *
	 * `strip`, on a phone over the board: one short band of tiles, and a spotlit face goes in the
	 * middle of the board (SpotlightFace). `column`, beside the board or in the Storyteller's
	 * pane: tiles three across, and a spotlit face big above them, with Back to small.
	 *
	 * Shown only while the room's call is on: the Storyteller starts and ends it with the Voice
	 * and video switch in More's Session (CallSwitch).
	 */
	interface Props {
		call: VoiceCall;
		layout: 'strip' | 'column';
	}
	let { call, layout }: Props = $props();

	const joined = $derived(call.status === 'in' || call.status === 'joining');
	const faces = $derived(callFaces(facesOf(call), joined));
	const place = $derived.by(() => {
		const view = call.view;
		if (!view) return t('voice.call.town');
		if (view.called) return t('voice.call.withStoryteller');
		if (view.here === TOWN) return t('voice.call.town');
		return view.rooms.find((room) => room.id === view.here)?.name ?? t('voice.call.town');
	});
	const spotlit = $derived(faces.find((face) => face.id === call.spotlit));
	const unavailable = $derived(call.status === 'unavailable' || call.status === 'failed');

	function nameOf(face: CallFace): string {
		return face.id === 'storyteller'
			? t('voice.call.storyteller')
			: face.name || t('voice.call.youAlone');
	}
	function marks(face: CallFace) {
		return face.you ? { muted: false, cameraOff: false } : heldOf(call.moderation, face.id);
	}
	function tap(face: CallFace): void {
		call.spotlight(call.spotlit === face.id ? undefined : face.id);
	}
</script>

<section class="call {layout}" aria-label={t('voice.call.title')} data-testid="call-panel">
	{#if call.on}
		<div class="head">
			<span class="where">
				<strong data-testid="call-place">{place}</strong>
				<span class="count">{t('voice.call.here', { count: faces.length })}</span>
			</span>
			<CallControls {call} />
		</div>
		{#if call.moderation.removed}
			<CallRemovedState {call} />
		{:else if unavailable}
			<NoneState as="div" text={call.problem} testid="call-problem" />
		{:else if !faces.length}
			<NoneState as="div" text={t('voice.call.notIn')} testid="call-empty" />
		{:else}
			{#if layout === 'column' && spotlit}
				<div class="spot" data-testid="call-spotlight">
					<div class="big">
						<CallFaceView
							face={spotlit}
							speaking={call.speaking.includes(spotlit.id)}
							{...marks(spotlit)}
						/>
					</div>
					<div class="spot-bar">
						<ReportCameraButton {call} member={spotlit.id} name={nameOf(spotlit)} />
						<Button onclick={() => call.spotlight(undefined)}>{t('voice.call.backToSmall')}</Button>
					</div>
				</div>
			{/if}
			<ul class="tiles">
				{#each faces as face (face.id)}
					<li data-spot={face.id === call.spotlit || undefined}>
						{#if face.id === YOU}
							<CallFaceView {face} speaking={call.speaking.includes(YOU)} />
						{:else}
							<button
								type="button"
								aria-pressed={face.id === call.spotlit}
								aria-label={face.id === call.spotlit
									? t('voice.call.spotlit', { name: nameOf(face) })
									: t('voice.call.spotlight', { name: nameOf(face) })}
								onclick={() => tap(face)}
							>
								<CallFaceView {face} speaking={call.speaking.includes(face.id)} {...marks(face)} />
							</button>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	{/if}
</section>

<style>
	.call {
		display: grid;
		gap: var(--space-2);
		align-content: start;
		min-inline-size: 0;
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		min-block-size: var(--tap-target);
	}
	.where {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
		min-inline-size: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.count {
		color: var(--on-surface-muted);
	}
	.tiles {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-1);
	}
	/* A phone's band: as many tiles across as fit, a fixed height, so the board below keeps
	   its size as people come and go. Wraps to more rows past that, scrolling inside the band. */
	.strip .tiles {
		grid-template-columns: repeat(auto-fill, minmax(calc(5 * var(--u)), 1fr));
		grid-auto-rows: calc(4.5 * var(--u));
		block-size: calc(4.5 * var(--u));
		overflow-y: auto;
	}
	.column .tiles {
		grid-template-columns: repeat(3, 1fr);
	}
	.column li {
		aspect-ratio: 4 / 3;
	}
	li {
		position: relative;
		min-inline-size: 0;
		border-radius: var(--radius-md);
	}
	li[data-spot] {
		outline: calc(0.15 * var(--u)) solid var(--accent);
		outline-offset: calc(-0.15 * var(--u));
	}
	li > button {
		all: unset;
		display: block;
		inline-size: 100%;
		block-size: 100%;
		min-block-size: var(--tap-target);
		cursor: pointer;
		border-radius: var(--radius-md);
	}
	li > button:focus-visible {
		box-shadow: var(--focus-glow);
	}
	.spot {
		display: grid;
		gap: var(--space-1);
	}
	.big {
		aspect-ratio: 4 / 3;
	}
	.spot-bar {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-2);
	}
</style>

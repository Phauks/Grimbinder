<script lang="ts">
	import { marksOf } from '#lib/core/sync/room-voice-moderation.ts';
	import FriendConfirm from '#lib/features/friends/FriendConfirm.svelte';
	import { facesFor, ownFace } from '#lib/features/voice/call-faces.ts';
	import CallFaceView from '#lib/features/voice/CallFaceView.svelte';
	import CaptionsStrip from '#lib/features/voice/CaptionsStrip.svelte';
	import { facesOf } from '#lib/features/voice/faces-of.ts';
	import { showGameCall, type GameCall } from '#lib/features/voice/game-call.svelte.ts';
	import { callEntries } from '#lib/features/voice/moderation/call-entries.ts';
	import OwnFace from '#lib/features/voice/OwnFace.svelte';
	import ScreenStage from '#lib/features/voice/ScreenStage.svelte';
	import type { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Menu, { type MenuEntry } from '#lib/ui/primitives/Menu.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { channelCall } from './channel-call.svelte.ts';
	import { facesShown } from './faces-shown.svelte.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';

	/**
	 * The faces of a voice channel this device is in (Trevor picked them as mocked, 2026-12-27):
	 * everyone there, sending anything or not, each with Report and Block in their ⋯, and Mute,
	 * Turn off camera and Remove for the group's owner or the item's author. A shared screen takes the faces' place.
	 */
	interface Props {
		held: GameCall;
		call: VoiceCall;
		wide: boolean;
	}
	let { held, call, wide }: Props = $props();
	// Another call is another page of it.
	// svelte-ignore state_referenced_locally
	showGameCall(held);

	const others = $derived(
		facesFor(
			facesOf(call),
			Object.keys(channelCall.people).filter((id) => id !== call.you)
		)
	);
	const own = $derived(ownFace(facesOf(call)));
	const screen = $derived(call.screen);
	/** Whom the owner took out stay listed to them, to be let back in. */
	const out = $derived(new Set(call.moderation.all?.removed));

	$effect(() => facesShown.showStage());

	let blocking = $state.raw<string>();
	let confirming = $state(false);

	const entries = (id: string, name: string): MenuEntry[] => [
		...(channelCall.owner ? callEntries(call, id) : []),
		{
			value: 'report',
			icon: 'reportCamera',
			label: t('reports.content'),
			divider: channelCall.owner,
			onSelect: () => channelCall.report(id)
		},
		{
			value: 'block',
			icon: 'block' as const,
			label: t('friends.block'),
			onSelect: () => {
				blocking = name;
				confirming = true;
			}
		}
	];
</script>

<div class="call" class:wide data-testid="channel-call">
	{#if call.moderation.removed}
		<NoneState
			as="div"
			fill
			icon="callRemove"
			text={t('voice-channels.removed', { who: channelCall.runBy })}
		/>
	{:else if call.status === 'unavailable' || call.status === 'failed'}
		<NoneState as="div" fill icon="callRemove" text={call.problem ?? ''} testid="call-problem" />
	{:else if screen.shown}
		<ScreenStage {call} away={t('voice-channels.showFaces')} />
	{:else}
		{#if screen.away}
			<div class="again">
				<Button icon="shareScreen" onclick={() => screen.leave(false)}
					>{t('voice.screen.again')}</Button
				>
			</div>
		{/if}
		<ul {@attach moreGlow}>
			{#each others as face (face.id)}
				<li data-testid="channel-face" data-name={face.name} {@attach facesShown.face(face.id)}>
					<CallFaceView
						fill
						{face}
						speaking={call.speaking.includes(face.id)}
						waiting={out.has(face.id) ? t('voice.moderation.out') : undefined}
						{...marksOf(call.moderation, face.id)}
					/>
					<span class="more"
						><Menu
							label={t('voice-channels.menu', { name: face.name })}
							items={entries(face.id, face.name)}
							triggerAttrs={{ 'data-testid': 'channel-more' }}
						/></span
					>
				</li>
			{/each}
			<li data-testid="channel-face" data-you><OwnFace {call} face={own} fill /></li>
		</ul>
	{/if}
	{#if held.captioned}<CaptionsStrip {call} />{/if}
</div>

<FriendConfirm
	asked={blocking ? { action: 'block', other: { username: blocking } } : undefined}
	bind:open={confirming}
/>

<style>
	.call {
		display: flex;
		flex-direction: column;
		min-block-size: 0;
	}
	.again {
		display: flex;
		justify-content: center;
		padding-block-start: var(--space-2);
	}
	ul {
		display: flex;
		flex: 1;
		flex-wrap: wrap;
		align-content: safe center;
		justify-content: center;
		gap: var(--space-3);
		min-block-size: 0;
		margin: 0;
		padding: var(--space-4);
		overflow-y: auto;
		list-style: none;
	}
	li {
		position: relative;
		display: grid;
		flex: 0 0 calc((100% - var(--space-3)) / 2);
		aspect-ratio: 4 / 3;
		border-radius: var(--radius-md);
		background: var(--surface-selected);
	}
	li :global(.face) {
		background: none;
	}
	.wide li {
		flex-basis: calc((100% - 2 * var(--space-3)) / 3);
	}
	.more {
		position: absolute;
		inset: 0 0 auto auto;
		z-index: var(--z-above-2);
	}
</style>

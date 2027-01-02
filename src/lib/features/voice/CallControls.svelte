<script lang="ts">
	import type { MediaKind } from '#lib/core/sync/room-voice.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { holding } from '#lib/ui/primitives/holding.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ReactButton from './ReactButton.svelte';
	import { YOU } from './call-faces.ts';
	import { callSettings } from './call-settings.svelte.ts';
	import { callWaiting } from './call-state.ts';
	import { gameCallOf } from './game-call.svelte.ts';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * This device's microphone and camera (no Join or Leave: in the room is in the call while the
	 * game has it on). In the middle of a phone's bottom bar on every tab (Trevor, 2026-12-22,
	 * picked "A: Middle of the bottom bar"), and in the top bar where the pane is beside the
	 * board. Before this device is in the call they set how it joins; in it they turn each on and
	 * off, and either way are remembered for the next game. While the room has voice, video or
	 * reactions off (CallSwitch), its button is gone (Trevor, 2026-12-28: "Don't show the icons for
	 * video if video is off, same for voice"); the tabs beside them keep their places. Each stays in
	 * place, disabled, in a browser that can't send cameras in calls (send-media.ts), the microphone
	 * while others are muted for a nomination, and says Joining until this device is in. One that is off is filled, so a glance tells; the
	 * microphone has a green ring while this device is heard, as a talking face.
	 *
	 * Beside them, React sends a quick emoji (Trevor, 2026-12-23), shown on this person's face and
	 * seat for a moment; off while they may not be seen, as at night. It needs neither a microphone
	 * nor a camera, so it is here with both off for the room (Trevor, 2027-01-02).
	 *
	 * With push to talk on, the microphone is held to talk instead.
	 *
	 * While the room's call is external (Servers), one button that opens it takes the microphone's
	 * and camera's place, or with no link for it, a word that says so.
	 */
	interface Props {
		call: VoiceCall;
		/** Just the one, beside its drop-down in the set-up (CallSetup). */
		only?: MediaKind;
		/** In a phone's bottom bar: each drawn as the tabs beside it, its state in a word. */
		bar?: boolean;
		/** React is beside them; a voice channel's page has its own. */
		react?: boolean;
	}
	let { call, only, bar = false, react = true }: Props = $props();
	const gameCall = gameCallOf();
	const talk = gameCall?.talk;
	/** Out of the call until its set-up is done, so both are off, and pressing either opens it. */
	const toSetUp = $derived(!only && !!gameCall?.needsSetup);
	/** The microphone is held to talk. */
	const held = $derived(!!talk?.on && !toSetUp);

	const inCall = $derived(call.status === 'in');
	const usable = $derived(
		call.on &&
			!call.moderation.removed &&
			((call.status === 'ready' && (!gameCall?.channel || toSetUp)) ||
				// In the call, but for a spectator who only listens.
				(inCall && call.camera))
	);
	/** A voice channel starts with both off, whatever games were last left at. */
	const channel = $derived(gameCall?.channel);
	const before = $derived(channel ? { mic: false, camera: false } : callSettings.current);
	const micOn = $derived(!toSetUp && (inCall ? !call.muted.audio : before.mic));
	const cameraOn = $derived(!toSetUp && (inCall ? !call.muted.video : before.camera));

	function toggle(kind: MediaKind): void {
		if (toSetUp && gameCall) {
			gameCall.setupOpen = true;
			return;
		}
		const on = kind === 'audio' ? !micOn : !cameraOn;
		if (channel) {
			if (kind === 'video' && channel.asksAge) return void channel.askCamera();
			return call.mute(kind, !on);
		}
		callSettings.update(kind === 'audio' ? { mic: on } : { camera: on });
		if (inCall) call.mute(kind, !on);
	}

	const waiting = $derived(callWaiting(call));

	/** A waiting room's call is on only while the Storyteller is there. */
	const waits = $derived(call.waitingRoom && !call.on);
	/** Set up whatever the room has on; before a waiting room's call is on, all keep their place. */
	const has = $derived({
		audio: only ? only === 'audio' : waits || call.room.voice,
		video: only ? only === 'video' : waits || call.room.video,
		react: !only && react && (waits || call.reactions.on)
	});
	interface Control {
		/** Turned off by this person. */
		off: boolean;
		/** Heard now. */
		live: boolean;
		icon: IconSlot;
		label: string;
		word: string;
		'aria-pressed': boolean;
		disabled: boolean;
	}
	const mic = $derived<Control>(
		talk && held
			? {
					off: false,
					live: talk.talking,
					icon: talk.talking ? 'mic' : 'micOff',
					label: t('voice.talk.hold'),
					word: t('voice.talk.button'),
					'aria-pressed': talk.talking,
					disabled: !talk.ready
				}
			: {
					off: !micOn,
					live: micOn && call.speaking.includes(YOU),
					icon: micOn ? 'mic' : 'micOff',
					label: micOn ? t('voice.call.micOff') : t('voice.call.micOn'),
					word: micOn ? t('voice.bar.mic') : t('voice.bar.micOff'),
					'aria-pressed': !micOn,
					disabled: !usable || !call.canTalk
				}
	);
	const camera = $derived<Control>({
		off: !cameraOn,
		live: false,
		icon: cameraOn ? 'camera' : 'cameraOff',
		label: cameraOn ? t('voice.call.cameraOff') : t('voice.call.cameraOn'),
		word: cameraOn ? t('voice.bar.camera') : t('voice.bar.cameraOff'),
		'aria-pressed': !cameraOn,
		// Pressed before they said they are old enough for one in a voice channel, it asks.
		disabled: !usable || !(call.canShow || (inCall && channel?.asksAge && call.cameras))
	});
</script>

{#snippet control(kind: MediaKind, { off, live, icon, label, word, ...state }: Control)}
	<!-- Joining again after a drop, they still work, so each is still called what it does. -->
	{@const name = state.disabled ? (waiting ?? label) : label}
	{@const press = kind === 'audio' && held ? undefined : () => toggle(kind)}
	{@const hold = talk && kind === 'audio' && held ? holding((on) => talk.hold(on)) : undefined}
	{@const testid = kind === 'audio' ? 'call-mic' : 'call-camera'}
	{#if bar}
		<button
			type="button"
			class="in-bar"
			aria-label={name}
			title={waiting ?? name}
			data-off={off || undefined}
			data-live={live || undefined}
			data-testid={testid}
			onclick={press}
			{...state}
			{@attach hold}
		>
			<span class="disc"><Icon name={icon} /></span>
			<span>{waiting ? t('voice.bar.joining') : word}</span>
		</button>
	{:else}
		<span class="one" data-off={off || undefined} data-live={live || undefined}
			><IconButton
				outlined
				{icon}
				label={name}
				title={waiting ?? name}
				data-testid={testid}
				onclick={press}
				{...state}
				{@attach hold}
			/></span
		>
	{/if}
{/snippet}

<span class="controls" class:bar data-in-toolbar={!bar || undefined} data-testid="call-controls">
	{#if call.discord}
		<!-- eslint-disable svelte/no-navigation-without-resolve -- an https address, checked (call-link.ts) -->
		{#if bar}<a
				class="in-bar"
				href={call.discord}
				target="_blank"
				rel="noopener noreferrer"
				data-testid="call-discord"
				><span class="disc"><Icon name="openInNewTab" /></span><span>{t('voice.discord.open')}</span
				></a
			>{:else}<Button href={call.discord} icon="openInNewTab" data-testid="call-discord"
				>{t('voice.discord.open')}</Button
			>{/if}
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	{:else if call.external}
		<span class={bar ? 'in-bar told' : 'outside'} data-testid="call-outside">
			{#if bar}<span class="disc"><Icon name="callOpen" /></span><span
					>{t('voice.discord.there')}</span
				>{:else}<Icon name="callOpen" />{t('voice.discord.title')}{/if}
		</span>
	{:else}
		{#if has.audio}{@render control('audio', mic)}{/if}
		{#if has.video}{@render control('video', camera)}{/if}
	{/if}
	{#if has.react}<ReactButton {call} {bar} />{/if}
</span>

<style>
	.controls {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
	}
	.controls.bar {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: 1fr;
		gap: 0;
		inline-size: 100%;
		block-size: 100%;
	}
	.one {
		display: inline-flex;
		border-radius: var(--button-radius);
	}
	/* Its own look for off, not a switch's ring: red would read as something wrong. */
	.one :global(.icon-button.icon-button) {
		box-shadow: var(--button-ring);
	}
	.one[data-off] :global(.icon-button:not(:disabled)) {
		background: var(--on-surface);
		color: var(--surface);
	}
	.one[data-live] {
		box-shadow: 0 0 0 calc(0.25 * var(--u)) var(--call-speaking);
	}
	.outside {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-block-size: var(--tap-target);
		padding-inline: var(--space-2);
		white-space: nowrap;
	}
	/* React's too (ReactButton). */
	.controls :global(.in-bar) {
		display: grid;
		place-items: center;
		align-content: center;
		min-inline-size: var(--tap-target);
		min-block-size: var(--tap-target);
		padding: 0;
		border: 0;
		background: none;
		color: var(--on-surface);
		font-family: var(--font-control);
		font-weight: var(--font-control-weight);
		font-size: 0.85rem;
		text-decoration: none;
		cursor: pointer;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
	}
	/* Only says where the call is: nothing to press. */
	.controls :global(.in-bar.told) {
		cursor: default;
	}
	.controls :global(.in-bar:disabled) {
		opacity: 0.5;
		cursor: default;
	}
	.controls :global(.disc) {
		display: grid;
		place-items: center;
		inline-size: 1.9rem;
		block-size: 1.9rem;
		border-radius: 50%;
		background: var(--surface-raised);
		box-shadow: var(--button-ring);
		font-size: 1.25rem;
	}
	.in-bar[data-off]:not(:disabled) .disc {
		background: var(--on-surface);
		color: var(--surface);
	}
	.in-bar[data-live] .disc {
		box-shadow: 0 0 0 calc(0.25 * var(--u)) var(--call-speaking);
	}
</style>

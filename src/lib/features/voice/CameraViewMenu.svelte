<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Popover from '#lib/ui/primitives/Popover.svelte';
	import CallSwitch from './CallSwitch.svelte';
	import {
		CAMERA_VIEWS,
		FACE_SHAPES,
		FACE_SIZES,
		TALK_LOOKS,
		callSettings,
		type CameraView,
		type FaceShape,
		type FaceSize,
		type TalkLook
	} from './call-settings.svelte.ts';
	import { callTrouble } from './call-state.ts';
	import { gameCallOf } from './game-call.svelte.ts';

	/**
	 * How this device shows the call's faces, in one small panel (Trevor, 2026-12-17): where
	 * they show ("options, alternative views, so that it could be on the board, or on the side"),
	 * how big on a seat ("takes up the space of the token, and the token they are is small") and
	 * their frame ("circles or squares/rectangles of the original video"). Each view is its own
	 * layout fed the same faces, so a new view is one more choice. Remembered on this device.
	 * First, this device's voice and video set-up (CallSetup); the button warns while something
	 * stops it from being heard or seen.
	 */
	const gameCall = gameCallOf();
	// A game with no Storyteller has no pane for these: whoever opened the room finds them here.
	const switches = $derived(gameCall?.holdsSwitches ? gameCall.call : undefined);
	let open = $state(false);
	let anchor = $state<HTMLElement>();
	const call = $derived(gameCall?.call);
	const trouble = $derived(!!call && callTrouble(call));
	const seats = $derived(callSettings.current.view === 'seats');
</script>

<span bind:this={anchor} class="anchor"
	><IconButton
		icon={trouble ? 'warning' : 'cameraView'}
		label={t(trouble ? 'voice.call.views.trouble' : 'voice.call.views')}
		aria-expanded={open}
		data-testid="call-views"
		onclick={() => (open = !open)}
	/></span
>
<Popover bind:open {anchor} title={t('voice.call.views')}>
	<div class="faces-panel" data-testid="call-faces-panel">
		{#if switches}<CallSwitch call={switches} />{/if}
		<!-- In place, off, until the Storyteller has the call on. -->
		<Button
			variant="quiet"
			icon={trouble ? 'warning' : 'settings'}
			disabled={!call?.on}
			data-testid="call-setup-open"
			onclick={() => {
				open = false;
				if (gameCall) gameCall.setupOpen = true;
			}}>{t('voice.setup.open')}</Button
		>
		<ChoiceGroup
			label={t('voice.call.where')}
			layout="joined"
			value={callSettings.current.view}
			options={CAMERA_VIEWS.map((view) => ({ value: view, label: t(`voice.call.view.${view}`) }))}
			onChange={(view: CameraView) => callSettings.update({ view })}
		/>
		<!-- Only the seats have a token to make room on; kept in place, off, for the other views. -->
		<ChoiceGroup
			label={t('voice.call.size')}
			layout="joined"
			disabled={!seats}
			value={callSettings.current.size}
			options={FACE_SIZES.map((size) => ({ value: size, label: t(`voice.call.size.${size}`) }))}
			onChange={(size: FaceSize) => callSettings.update({ size })}
		/>
		<ChoiceGroup
			label={t('voice.call.shape')}
			layout="joined"
			value={callSettings.current.shape}
			options={FACE_SHAPES.map((shape) => ({
				value: shape,
				label: t(`voice.call.shape.${shape}`)
			}))}
			onChange={(shape: FaceShape) => callSettings.update({ shape })}
		/>
		<ChoiceGroup
			label={t('voice.call.talkLook')}
			layout="joined"
			value={callSettings.current.talkLook}
			options={TALK_LOOKS.map((look) => ({ value: look, label: t(`voice.call.talkLook.${look}`) }))}
			onChange={(talkLook: TalkLook) => callSettings.update({ talkLook })}
		/>
	</div>
</Popover>

<style>
	.anchor {
		display: inline-flex;
	}
	.faces-panel {
		display: grid;
		gap: var(--space-3);
	}
</style>

<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import CallSwitch from './CallSwitch.svelte';
	import OwnRecordSwitches from './recording/OwnRecordSwitches.svelte';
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
	 * The Call view of a game's pane, after Chat (Trevor, 2026-12-22, picked "A: Call, a view in
	 * the right nav"): what is on for everyone, on the one device that decides it (the
	 * Storyteller's, or whoever opened the room of a game with none), then what is only for this
	 * device: its voice and video set-up (CallSetup), and how it shows the faces.
	 *
	 * Those are where they show ("options, alternative views, so that it could be on the board,
	 * or on the side", 2026-12-17), how big on a seat ("takes up the space of the token, and the
	 * token they are is small") and their frame ("circles or squares/rectangles of the original
	 * video"). Each is its own layout fed the same faces, so a new one is one more choice.
	 */
	interface Props {
		/** This device turns the call on and off for everyone. */
		everyone?: boolean;
		/** Its room can't be told now: the switches keep their place, off. */
		offline?: boolean;
		/** As CallSwitch's. */
		nominations?: boolean;
	}
	const gameCall = gameCallOf();
	let {
		everyone = !!gameCall?.holdsSwitches && !gameCall.inside,
		offline = false,
		nominations
	}: Props = $props();
	const call = $derived(gameCall?.call);
	const trouble = $derived(callTrouble(call));
	const seats = $derived(callSettings.current.view === 'seats');
</script>

<div class="call-view" data-testid="call-view">
	{#if everyone}
		<PageSection title={t('voice.call.everyone')} level={3}>
			<CallSwitch {call} {offline} {nominations} />
		</PageSection>
	{/if}
	<PageSection title={t('voice.call.yours')} level={3}>
		<div class="yours">
			<!-- In place, off, until the call is on. -->
			<Button
				variant="quiet"
				icon={trouble ? 'warning' : 'settings'}
				disabled={!call?.on}
				data-testid="call-setup-open"
				onclick={() => {
					if (gameCall) gameCall.setupOpen = true;
				}}>{t(trouble ? 'voice.setup.openTrouble' : 'voice.setup.open')}</Button
			>
			<OwnRecordSwitches {call} />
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
				options={TALK_LOOKS.map((look) => ({
					value: look,
					label: t(`voice.call.talkLook.${look}`)
				}))}
				onChange={(talkLook: TalkLook) => callSettings.update({ talkLook })}
			/>
		</div>
	</PageSection>
</div>

<style>
	.call-view {
		display: grid;
		gap: var(--space-4);
	}
	.yours {
		display: grid;
		gap: var(--space-3);
	}
</style>

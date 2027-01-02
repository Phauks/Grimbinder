<script lang="ts">
	import { AGES } from '#lib/core/ages.ts';
	import { VIDEOS } from '#lib/ui/layout/arrangement.ts';
	import { videosPlace } from '#lib/ui/layout/panel-layout.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ActionRow from '#lib/ui/primitives/ActionRow.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import CallSwitch from './CallSwitch.svelte';
	import type { NightTalk } from './night-talk.ts';
	import Servers from './Servers.svelte';
	import VideoQuality from './quality/VideoQuality.svelte';
	import OwnRecordSwitches from './recording/OwnRecordSwitches.svelte';
	import OwnStreamSwitches from './streaming/OwnStreamSwitches.svelte';
	import StreamThis from './streaming/StreamThis.svelte';
	import {
		CAMERA_VIEWS,
		FACE_SHAPES,
		FACE_SIZES,
		SCREEN_PLACES,
		TALK_LOOKS,
		callSettings,
		type FaceShape,
		type FaceSize,
		type ScreenPlace,
		type TalkLook
	} from './call-settings.svelte.ts';
	import { callAge } from './call-age.svelte.ts';
	import { screensHere } from './call-screen.svelte.ts';
	import { callTrouble } from './call-state.ts';
	import { callFloat } from './float/call-float.svelte.ts';
	import { gameCallOf } from './game-call.svelte.ts';

	/**
	 * The Call view of a game's pane, after Chat (Trevor, 2026-12-22, picked "A: Call, a view in
	 * the right nav"), in parts that each open and close (Trevor, 2026-12-23). Where You Talk is where
	 * the call runs (Trevor, 2026-12-26: "should likely be implemented in right sidebar"). Room Settings
	 * is what is on for everyone: every device shows it, and the one that runs the room changes it
	 * (the Storyteller's, or whoever opened the room of a game with none). Only for you is this
	 * device's own: its voice and video set-up (CallSetup), and how it shows the faces. The waiting
	 * room has no Room Settings: its call is on while the Storyteller is there (room-waiting.ts).
	 *
	 * Those are where they show ("options, alternative views, so that it could be on the board,
	 * or on the side", 2026-12-17), how big on a seat ("takes up the space of the token, and the
	 * token they are is small") and their frame ("circles or squares/rectangles of the original
	 * video"). Each is its own layout fed the same faces, so a new one is one more choice.
	 *
	 * The small window (call-float.svelte.ts) is here only in a browser that has one, and its
	 * switch only in one that opens it by itself.
	 */
	interface Props {
		/** This device changes Room Settings; any other only sees them. */
		runs?: boolean;
		/** Its room can't be told now: the switches keep their place, off. */
		offline?: boolean;
		/** As CallSwitch's. */
		nominations?: boolean;
		night?: NightTalk;
		/**
		 * The room's place in Public games, first in Room Settings (Trevor, 2027-01-01: "public
		 * listing should be moved to call"); given only on the Storyteller's device.
		 */
		listing?: { on: boolean; open: () => void };
		/**
		 * Where this game's screen has faces (Trevor, 2027-01-02, only what a game uses): on seats
		 * with a token each (the grim), on plain seats, or only on the row of people over an open
		 * table, where there is nothing to choose.
		 */
		facesOn?: 'tokens' | 'seats' | 'people';
	}
	const gameCall = gameCallOf();
	let {
		runs = !!gameCall?.holdsSwitches,
		offline = false,
		nominations,
		night,
		listing,
		facesOn = 'tokens'
	}: Props = $props();
	const call = $derived(gameCall?.call);
	const trouble = $derived(callTrouble(call));
	/** Allowed in the room, nobody else shares, and this device is in the call, with a camera or not. */
	const canShare = $derived(
		!!call?.screen.may &&
			!call.screen.who &&
			!call.camerasOff &&
			call.camera &&
			call.status === 'in'
	);
	/** With voice and video off nobody has asked them their age yet, as the call's set-up does. */
	let askAge = $state(false);
	function share() {
		if (call?.screen.own) call.screen.stop();
		else if (callAge.needed) askAge = true;
		else void call?.screen.share().catch(() => toast(t('voice.screen.failed')));
	}
	const seats = $derived(callSettings.current.view === 'seats');
	/** The faces may be in a panel of their own (plan M225): none of the places here, until one is picked. */
	const place = videosPlace();
</script>

<div data-testid="call-view">
	{#if !call?.waitingRoom}
		<Collapsible title={t('voice.where.title')} storageKey="call.servers" level={3}>
			<Servers {call} {offline} {runs} />
		</Collapsible>
		<Collapsible title={t('voice.call.roomSettings')} storageKey="call.room-settings" level={3}>
			{#if listing}
				<div class="listing">
					<ActionRow
						icon="players"
						label={t('public-games.listing')}
						value={t(listing.on ? 'public-games.listingOn' : 'public-games.listingOff')}
						disabled={offline}
						data-testid="call-public-listing"
						onclick={listing.open}
					/>
				</div>
			{/if}
			<CallSwitch {call} {offline} readOnly={!runs} {nominations} {night} />
		</Collapsible>
	{/if}
	<Collapsible title={t('voice.call.yours')} storageKey="call.yours" level={3}>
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
			<VideoQuality {call} />
			{#if call?.stream}<StreamThis {call} />{/if}
			{#if callFloat.possible}
				<Button
					variant="quiet"
					icon={callFloat.open ? 'close' : 'openInNewTab'}
					disabled={!call?.on || !callFloat.allowed}
					data-testid="call-float-open"
					onclick={() => (callFloat.open ? callFloat.close() : void callFloat.show())}
					>{t(callFloat.open ? 'voice.float.close' : 'voice.float.open')}</Button
				>
			{/if}
			{#if callFloat.opensItself}
				<Toggle
					label={t('voice.float.onLeave')}
					description={t('voice.float.onLeaveHint')}
					checked={callSettings.current.floatOnLeave}
					onChange={(floatOnLeave) => callSettings.update({ floatOnLeave })}
				/>
			{/if}
			<!-- No phone or tablet can share its screen, so none has the button. -->
			{#if screensHere()}<div class="share">
					<Button
						variant="quiet"
						icon="shareScreen"
						disabled={(!canShare || callAge.checking) && !call?.screen.own}
						data-testid="share-screen"
						onclick={share}
						>{t(call?.screen.own ? 'voice.screen.stop' : 'voice.screen.share')}</Button
					>
					<p>{t('voice.screen.advice')}</p>
				</div>{/if}
			<OwnRecordSwitches {call} withRecordings />
			{#if call?.stream}<OwnStreamSwitches {call} />{/if}
			{#if facesOn !== 'people'}
				<ChoiceGroup
					testid="call-faces-where"
					label={t('voice.call.where')}
					layout="joined"
					value={place()?.holds(VIDEOS) ? '' : callSettings.current.view}
					options={CAMERA_VIEWS.map((view) => ({
						value: view,
						label: t(`voice.call.view.${view}`)
					}))}
					onChange={(view) => {
						if (!view) return;
						place()?.dropVideos();
						callSettings.update({ view });
					}}
				/>
			{/if}
			{#if facesOn === 'tokens'}
				<!-- Only the seats have a token to make room on; kept in place, off, for the other views. -->
				<ChoiceGroup
					label={t('voice.call.size')}
					layout="joined"
					disabled={!seats}
					value={callSettings.current.size}
					options={FACE_SIZES.map((size) => ({ value: size, label: t(`voice.call.size.${size}`) }))}
					onChange={(size: FaceSize) => callSettings.update({ size })}
				/>
			{/if}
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
			{#if facesOn === 'tokens'}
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
			{/if}
			<ChoiceGroup
				label={t('voice.screen.where')}
				layout="joined"
				value={callSettings.current.screen}
				options={SCREEN_PLACES.map((place) => ({
					value: place,
					label: t(`voice.screen.where.${place}`)
				}))}
				onChange={(screen: ScreenPlace) => callSettings.update({ screen })}
			/>
		</div>
	</Collapsible>
</div>
<ConfirmDialog
	bind:open={askAge}
	title={t('voice.screen.age', { age: AGES.call })}
	onConfirm={() => {
		callAge.say();
		share();
	}}
/>

<style>
	.yours {
		display: grid;
		gap: var(--space-3);
	}
	.listing {
		padding-block-end: var(--space-2);
	}
	.share {
		display: grid;
		gap: var(--space-1);
	}
	.share p {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
</style>

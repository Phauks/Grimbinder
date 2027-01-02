<script lang="ts">
	import { BRAND } from '#lib/core/brand.ts';
	import { PRIVATE_WITH, type PrivateWith } from '#lib/core/data/ruleset/parts/communication.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { formatBytes } from '#lib/i18n/bytes.ts';
	import { PRO_RECORDING_BYTES } from '#lib/core/record/playback.ts';
	import WhoCanTalk from '#lib/features/nomination-vote/WhoCanTalk.svelte';
	import { gameHasNights } from '#lib/features/reference/game-words.svelte.ts';
	import NightSwitches from './NightSwitches.svelte';
	import type { NightTalk } from './night-talk.ts';
	import { hasCall } from '#lib/core/sync/room-voice.ts';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * The Storyteller starts and ends the room's call (online play), its voice and its video
	 * apart (Trevor, 2026-12-17: "make voice and video separate controls, a game can have one but
	 * not the other, ex) charades, audio only games"). The call is on while either is; both off
	 * ends it for everyone. Typed chat is a third switch (Trevor, 2026-12-17: "even if voice and
	 * video is on, having chat on is still a storyteller decision"), and works with both off. So do
	 * quick emoji and screen sharing (Trevor, 2027-01-02: "without having the webcam enabled or on").
	 * Record is a fourth and Streaming a fifth: each person still says yes for themselves
	 * (RecordYou, StreamedYou).
	 * Then who can talk in each part of a nomination (WhoCanTalk); everyone by default. Last,
	 * whom players may message privately (Trevor's pick, 2026-12-24: "A: one choice") and what
	 * they may do at night (NightSwitches), which follows it in a game with nights.
	 *
	 * Everyone else sees them as they are set, and can't change them (Trevor, 2026-12-23:
	 * "Players should be allowed to see this, but not edit"); the room refuses it too
	 * (`storytellerOnly`).
	 *
	 * While the room's call is external (Servers), Voice and Video are off here and stay in place,
	 * disabled.
	 */
	interface Props {
		/** None until the game has a room: the switches keep their place, off. */
		call: VoiceCall | undefined;
		/** The room can't be told now (its connection is down): off too, as they were set. */
		offline?: boolean;
		/** This device only sees them: another one runs the room. */
		readOnly?: boolean;
		/**
		 * This game's nominations open on players' devices, so the room knows of them. Left out by
		 * a game with none, which has no switch for them.
		 */
		nominations?: boolean;
		/** Whom players may message and what they may do at night; left out by a game with no Storyteller to say so. */
		night?: NightTalk;
	}
	let { call, offline = false, readOnly = false, nominations, night }: Props = $props();
	const off = $derived(!call || offline || readOnly);
	/** The game never has voice or cameras, as a slow game: they can be turned off, not on. */
	const noCall = $derived(!!call?.view && !hasCall(call.view.communication));
	/**
	 * A slow game keeps its chat for weeks, and all of it goes when chat is turned off. The switch
	 * shows off while it asks, and Cancel puts it back.
	 */
	let askChatOff = $state(false);
	const chatSwitch = (on: boolean) => call?.control({ type: 'voice-on', on, kind: 'chat' });
	function setChat(on: boolean): void {
		if (!on && call?.keepsChat) askChatOff = true;
		else chatSwitch(on);
	}

	// Record was refused: the Pro member's recordings fill their space. Said once, on the device
	// that pressed it, and not again when the room's state is read later.
	let toldFull: number | undefined;
	/** How recent a refusal must be to say so: a later look at the room's state isn't one. */
	const FULL_FRESH_MS = 60_000;
	$effect(() => {
		const full = call?.recording.full;
		if (!full || full === toldFull || readOnly) return;
		toldFull = full;
		if (Date.now() - full < FULL_FRESH_MS)
			toast(t('voice.record.full', { limit: formatBytes(PRO_RECORDING_BYTES) }));
	});
</script>

<span class="switches" data-testid="call-switch">
	{#if readOnly}<span class="why">{t('voice.call.roomSettingsWhose')}</span>{/if}
	<Toggle
		fromRoom
		label={t('voice.call.voice')}
		checked={!!call?.room.voice}
		disabled={off || !!call?.external || (noCall && !call?.room.voice)}
		onChange={(on) => call?.control({ type: 'voice-on', on, kind: 'audio' })}
	/>
	<Toggle
		fromRoom
		label={t('voice.call.video')}
		checked={!!call?.room.video}
		disabled={off || !!call?.external || (noCall && !call?.room.video)}
		onChange={(on) => call?.control({ type: 'voice-on', on, kind: 'video' })}
	/>
	<Toggle
		fromRoom
		label={t('voice.call.chat')}
		checked={!!call?.chatOn && !askChatOff}
		disabled={off}
		onChange={setChat}
	/>
	<!-- Quick emoji on people's faces (Trevor, 2026-12-28): on until turned off. -->
	<Toggle
		fromRoom
		label={t('voice.react.switch')}
		checked={!!call?.reactions.on}
		disabled={off || (noCall && !call?.reactions.on)}
		onChange={(on) => call?.control({ type: 'voice-reactions', on })}
	/>
	<!-- Off until chosen: it is more to send, and a screen can show more than its owner meant. -->
	<Toggle
		fromRoom
		label={t('voice.screen.switch')}
		checked={!!call?.screen.allowed}
		disabled={off || (noCall && !call?.screen.allowed)}
		onChange={(on) => call?.control({ type: 'voice-screens', on })}
	/>
	<!-- Recording (Trevor, 2026-12-22: "should be pro"): where the room can record, in a game
	with Pro; the server refuses a start without it too (room-record.ts). -->
	<Toggle
		fromRoom
		label={t('voice.record.switch')}
		checked={!!call?.recording.on}
		disabled={off || !call?.recording.available || (!call.pro && !call.recording.on)}
		note={call?.route.onHost
			? t('voice.record.onHost', { app: BRAND.shortName })
			: call?.recording.available && !call.pro && !call.recording.on
				? t('voice.record.needsPro')
				: undefined}
		onChange={(on) => call?.control({ type: 'voice-record', on })}
	/>
	<!--
		Streaming a game (plan M175): only on a server that can (STREAM_VIEW). The waiting
		room's call has no stream, so stepping into it takes this one's away.
	-->
	{#if call?.stream}<Toggle
			fromRoom
			label={t('stream.switch')}
			checked={!!call?.stream?.on}
			disabled={off}
			onChange={(on) => call?.control({ type: 'stream-allow', on })}
		/>{/if}
	{#if nominations !== undefined}<div class="talk">
			<WhoCanTalk
				talk={call?.moderation.talk}
				disabled={off || !nominations || !call?.room.voice}
				onChange={(part, choice) =>
					call?.control({ type: 'voice-nomination-talk', part, ...(choice && { choice }) })}
			/>
		</div>{/if}
	{#if night}<div class="talk" data-testid="private-with">
			<Select
				label={t('voice.private.title')}
				value={night.privateWith}
				options={PRIVATE_WITH.map((who) => ({ value: who, label: t(`voice.private.${who}`) }))}
				disabled={off || !night.changePrivateWith || !call?.chatOn}
				onChange={(who) => night.changePrivateWith?.(who as PrivateWith)}
			/>
		</div>
		{#if gameHasNights()}<NightSwitches {call} {night} disabled={off} />{/if}{/if}
</span>
<ConfirmDialog
	bind:open={askChatOff}
	danger
	title={t('voice.chat.off.title')}
	description={t('voice.chat.off.text')}
	onConfirm={() => chatSwitch(false)}
/>

<style>
	.switches {
		display: grid;
		gap: var(--space-2);
	}
	.why {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	.talk {
		display: grid;
		grid-column: 1 / -1;
	}
</style>

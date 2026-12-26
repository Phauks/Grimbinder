<script lang="ts">
	import { resolve } from '$app/paths';
	import { AGES } from '#lib/core/ages.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import CallControls from './CallControls.svelte';
	import CallHealth from './CallHealth.svelte';
	import TalkChoice from './TalkChoice.svelte';
	import VolumeList from './VolumeList.svelte';
	import { blur } from './blur/blur-state.svelte.ts';
	import CaptionMyVoice from './captions/CaptionMyVoice.svelte';
	import CaptionsDownload from './captions/CaptionsDownload.svelte';
	import { callAge } from './call-age.svelte.ts';
	import { callSettings } from './call-settings.svelte.ts';
	import { setupClosed } from './setup-closed.svelte.ts';
	import type { GameCall } from './game-call.svelte.ts';

	/**
	 * This device's voice and video (tester feedback piece B, Trevor picked Build 2026-12-22):
	 * on or off, which microphone and camera, a sound check, and what is wrong with how to fix
	 * it. It opens by itself once, before this device's first call, so the browser's question
	 * about the microphone never comes out of nowhere; closing it any way joins the call. Someone
	 * with no account says here, once per device, that they are old enough for a call (Trevor,
	 * 2026-12-22: "13 for calls"), and until they do this device stays out of it; closed
	 * without that, it doesn't open by itself again in this room (setup-closed.svelte.ts). After
	 * that the Call view opens it (CallView), with how loud everyone else is here. `CallSetup`
	 * mounts it, so its code downloads the first time it opens.
	 *
	 * Signing and captions are each person's own choice too (Trevor, 2026-12-22: "enabled per
	 * user"): I sign, reading captions, and letting your own voice be captioned. Reading them takes
	 * a download, as each device writes its own.
	 */
	interface Props {
		gameCall: GameCall;
		open?: boolean;
	}
	let { gameCall, open = $bindable(false) }: Props = $props();
	const call = $derived(gameCall.call);

	/** Joining failed, or it has no microphone and only listens: the button joins again. */
	const again = $derived(
		!!call && (call.status === 'failed' || (call.status === 'in' && call.maySend && !call.camera))
	);

	/** This device isn't in its first call yet, so the button joins it. */
	const first = $derived(!callSettings.current.ready || callAge.needed);
	/** Old enough, as this person says while the set-up is open; kept once they join. */
	let oldEnough = $state(false);

	function close(): void {
		if (!callSettings.current.ready && !callAge.needed) callSettings.update({ ready: true });
		if (callAge.needed) setupClosed.close(call?.code);
		open = false;
		oldEnough = false;
	}
	function confirm(): void {
		if (oldEnough) callAge.say();
		// Out of the call, being in the room joins it (followGameCall), asking for the microphone.
		if (again) call?.leave();
		close();
	}
</script>

{#if call?.on}
	<Dialog
		bind:open={() => open, (now) => (now ? (open = true) : close())}
		title={t('voice.setup.title')}
	>
		<div class="setup" data-testid="call-setup">
			<CallHealth
				keeper={call.keeper}
				callProblem={call.problem ?? (blur.failed ? t('voice.blur.failed') : undefined)}
			>
				{#snippet onOff(kind)}<CallControls {call} only={kind} />{/snippet}
				{#snippet talk()}<TalkChoice talk={gameCall.talk} />{/snippet}
				{#snippet camera()}
					<Toggle
						label={t('voice.setup.blur')}
						description={t('voice.setup.blurHint')}
						checked={callSettings.current.blur}
						onChange={(on) => {
							callSettings.update({ blur: on });
							void call.keeper.blurChanged();
						}}
					/>
					<Toggle
						label={t('voice.setup.signs')}
						description={t('voice.setup.signsHint')}
						checked={callSettings.current.signs}
						onChange={(signs) => callSettings.update({ signs })}
					/>
				{/snippet}
			</CallHealth>
			{#if gameCall.captionable}
				<div class="own">
					<Toggle
						label={t('voice.setup.captions')}
						description={t('voice.setup.captionsHint')}
						checked={callSettings.current.captions}
						onChange={(captions) => callSettings.update({ captions })}
					/>
					<CaptionsDownload turnsOn="captions" />
					<CaptionMyVoice kept={call.captions.state.kept} />
				</div>
			{/if}
			{#if call.status === 'in' && gameCall.volumes}
				<VolumeList {call} volumes={gameCall.volumes} />
			{/if}
		</div>
		{#snippet actions()}
			{#if callAge.needed}
				<div class="age">
					<Toggle
						label={t('voice.setup.age', { age: AGES.call })}
						checked={oldEnough}
						onChange={(on) => (oldEnough = on)}
					/>
					<a href={resolve('/ages')} target="_blank" rel="noopener">{t('shell.ages')}</a>
				</div>
			{/if}
			<ModalActions
				onConfirm={confirm}
				disabled={first ? callAge.needed && !oldEnough : !again}
				confirmLabel={t(first ? 'voice.setup.join' : 'voice.setup.again')}
			/>
		{/snippet}
	</Dialog>
{/if}

<style>
	.setup {
		display: grid;
		gap: var(--space-2);
	}
	.age {
		display: grid;
	}
	/* Each switch has its own padding; more between them pushed the last off a phone. */
	.own {
		display: grid;
	}
</style>

<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import CallControls from './CallControls.svelte';
	import CallHealth from './CallHealth.svelte';
	import TalkChoice from './TalkChoice.svelte';
	import VolumeList from './VolumeList.svelte';
	import { callSettings } from './call-settings.svelte.ts';
	import type { GameCall } from './game-call.svelte.ts';

	/**
	 * This device's voice and video (tester feedback piece B, Trevor picked Build 2026-12-22):
	 * on or off, which microphone and camera, a sound check, and what is wrong with how to fix
	 * it. It opens by itself once, before this device's first call, so the browser's question
	 * about the microphone never comes out of nowhere; closing it any way joins the call. After
	 * that the Call view opens it (CallView), with how loud everyone else is here. Mounted once,
	 * beside the screen.
	 *
	 * Signing and captions are each person's own choice too (Trevor, 2026-12-22: "enabled per
	 * user"): I sign, reading captions, and letting your own voice be captioned. Captions need a
	 * server that can make them, which the room says before this opens.
	 */
	interface Props {
		gameCall: GameCall;
	}
	let { gameCall }: Props = $props();
	const call = $derived(gameCall.call);

	/** Joining failed, or it has no microphone and only listens: the button joins again. */
	const again = $derived(
		!!call && (call.status === 'failed' || (call.status === 'in' && call.maySend && !call.camera))
	);

	function close(): void {
		if (!callSettings.current.ready) callSettings.update({ ready: true });
		gameCall.setupOpen = false;
	}
	function confirm(): void {
		// Out of the call, being in the room joins it (followGameCall), asking for the microphone.
		if (again) call?.leave();
		close();
	}
</script>

{#if call?.on}
	<Dialog
		bind:open={() => gameCall.setupOpen, (open) => (open ? (gameCall.setupOpen = true) : close())}
		title={t('voice.setup.title')}
	>
		<div class="setup" data-testid="call-setup">
			<CallHealth keeper={call.keeper} callProblem={call.problem}>
				{#snippet onOff(kind)}<CallControls {call} only={kind} />{/snippet}
				{#snippet talk()}<TalkChoice talk={gameCall.talk} />{/snippet}
				{#snippet camera()}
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
					<Toggle
						label={t('voice.setup.captionMe')}
						description={t(
							call.captions.state.kept ? 'voice.setup.captionMeKept' : 'voice.setup.captionMeHint'
						)}
						checked={callSettings.current.captionMe}
						onChange={(captionMe) => callSettings.update({ captionMe })}
					/>
				</div>
			{/if}
			{#if call.status === 'in' && gameCall.volumes}
				<VolumeList {call} volumes={gameCall.volumes} />
			{/if}
		</div>
		{#snippet actions()}
			<ModalActions
				onConfirm={confirm}
				disabled={callSettings.current.ready && !again}
				confirmLabel={t(callSettings.current.ready ? 'voice.setup.again' : 'voice.setup.join')}
			/>
		{/snippet}
	</Dialog>
{/if}

<style>
	.setup {
		display: grid;
		gap: var(--space-2);
	}
	/* Each switch has its own padding; more between them pushed the last off a phone. */
	.own {
		display: grid;
	}
</style>

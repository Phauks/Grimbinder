<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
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
	 * that the cog on your own face opens it (OwnFace), with how loud everyone else is here.
	 * Mounted once, beside the screen.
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
			</CallHealth>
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
		gap: var(--space-4);
	}
</style>

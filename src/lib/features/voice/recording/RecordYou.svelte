<script lang="ts">
	import { isCo } from '#lib/core/sync/room-voice.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import CameraRecording from './CameraRecording.svelte';
	import OwnRecordSwitches from './OwnRecordSwitches.svelte';

	/**
	 * When a recording starts, each person is asked once, with both switches off, whether to be recorded; closing
	 * it leaves them off (section 1). The same switches stay in Call. That it is recorded shows
	 * in LiveMark.
	 */
	interface Props {
		call: VoiceCall;
	}
	let { call }: Props = $props();

	const rec = $derived(call.recording);
	// Until the Pro member is known on the room (room-pro.ts), the Storyteller turned it on.
	const name = $derived(t('voice.call.storyteller'));
	/** The recording this device last asked about, so each is asked once (not shown). */
	let asked: string | undefined;
	let open = $state(false);

	$effect(() => {
		const id = rec.on && !isCo(call.you) ? (rec.recording?.id ?? 'on') : undefined;
		if (!id || asked === id) return;
		asked = id;
		open = true;
	});
	$effect(() => {
		if (!rec.on) open = false;
	});
</script>

<CameraRecording {call} />

<Dialog bind:open title={t('voice.record.title')}>
	<div class="ask" data-testid="record-you">
		<p>{t('voice.record.body', { name })}</p>
		<OwnRecordSwitches {call} />
		<!-- Someone near them who said no is still heard through their microphone (condition 10). -->
		<p class="small">{t('voice.record.near')}</p>
		<p class="small">{t('voice.record.small', { name })}</p>
	</div>
	{#snippet actions()}
		<Button variant="solid" onclick={() => (open = false)} data-testid="record-you-done"
			>{t('voice.record.done')}</Button
		>
	{/snippet}
</Dialog>

<style>
	.ask {
		display: grid;
		gap: var(--space-3);
	}
	.ask p {
		margin: 0;
	}
	.small {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
</style>

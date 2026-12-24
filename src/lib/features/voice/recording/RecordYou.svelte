<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import CameraRecording from './CameraRecording.svelte';
	import OwnRecordSwitches from './OwnRecordSwitches.svelte';

	/**
	 * While a game is recorded, everyone in the call sees the Recording mark, spectators and late
	 * joiners too, over the screen so nothing moves (consent-wording.md, section 4.8). When it
	 * starts, each person is asked once, with both switches off, whether to be recorded; closing
	 * it leaves them off (section 1). The same switches stay in Call.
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
		const id = rec.on ? (rec.recording?.id ?? 'on') : undefined;
		if (!id || asked === id) return;
		asked = id;
		open = true;
	});
	$effect(() => {
		if (!rec.on) open = false;
	});
</script>

<CameraRecording {call} />
{#if rec.on}<p class="mark" role="status" data-testid="recording-mark">
		<span class="dot"></span>{t('voice.record.mark')}
	</p>{/if}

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
	.mark {
		position: fixed;
		z-index: var(--z-toast);
		inset-block-start: max(var(--space-2), env(safe-area-inset-top));
		inset-inline-start: 50%;
		translate: -50% 0;
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
		margin: 0;
		padding: 0.3em 0.75em;
		border-radius: var(--radius-full);
		background: var(--danger);
		color: var(--on-button);
		font-size: 0.85rem;
		font-weight: 700;
		pointer-events: none;
	}
	.dot {
		inline-size: 0.55em;
		block-size: 0.55em;
		border-radius: 50%;
		background: currentColor;
	}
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

<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import OwnStreamSwitches from './OwnStreamSwitches.svelte';

	/**
	 * When someone starts to stream the game, everyone else is asked once, with both switches off,
	 * whether their voice and camera go on it; closing it leaves them off. A late joiner is asked
	 * as they arrive. The streamer has the same switches beside their link (StreamThis).
	 */
	interface Props {
		call: VoiceCall;
	}
	let { call }: Props = $props();

	const live = $derived(call.stream?.live);
	/** Whose stream this device last asked about, so a new link doesn't ask again (not shown). */
	let asked: string | undefined;
	let open = $state(false);

	$effect(() => {
		// The waiting room's call has none: back from it is no reason to ask again.
		if (!call.stream) return;
		const by = live?.by;
		if (by === asked) return;
		asked = by;
		open = by !== undefined && by !== call.you;
	});
</script>

<Dialog
	bind:open
	title={live?.name ? t('stream.ask.title', { name: live.name }) : t('stream.ask.titleNobody')}
>
	<div class="ask" data-testid="streamed-you">
		<p>{t('stream.ask.body')}</p>
		<OwnStreamSwitches {call} />
		<p class="small">{t('stream.ask.off')}</p>
		<p class="small">{t('stream.ask.others')}</p>
	</div>
	{#snippet actions()}
		<Button variant="solid" onclick={() => (open = false)}>{t('voice.record.done')}</Button>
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

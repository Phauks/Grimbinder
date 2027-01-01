<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import OwnStreamSwitches from './OwnStreamSwitches.svelte';

	/** What StreamedYou asks, loaded when a stream starts: few games have one. */
	interface Props {
		call: VoiceCall;
		open: boolean;
	}
	let { call, open = $bindable() }: Props = $props();

	const live = $derived(call.stream?.live);
</script>

<Dialog
	bind:open
	title={live?.name ? t('stream.ask.title', { name: live.name }) : t('stream.ask.titleNobody')}
>
	<div class="ask" data-testid="streamed-you">
		<p>{t('stream.ask.body')}</p>
		<p>{t('stream.ask.twitch')}</p>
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

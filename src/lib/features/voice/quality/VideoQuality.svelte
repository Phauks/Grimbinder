<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import { deviceCheck } from './device-check.svelte.ts';
	import { qualityIn } from './quality-in.ts';

	/**
	 * How good this device's video can be, on the button that opens what it depends on (Trevor,
	 * 2026-12-27, picked "A button that opens a window"). It only says so once tested.
	 */
	interface Props {
		call: VoiceCall | undefined;
	}
	let { call }: Props = $props();
	let open = $state(false);
	const quality = $derived(qualityIn(call, deviceCheck.found));
</script>

<Button variant="quiet" icon="info" data-testid="video-quality" onclick={() => (open = true)}
	>{quality
		? t('voice.quality.open', { size: `${quality.lines}p` })
		: t('voice.quality.title')}</Button
>
<LazyDialog load={() => import('./VideoQualityDialog.svelte')} bind:open {call} />

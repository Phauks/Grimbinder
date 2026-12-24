<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { readAloud } from '#lib/ui/read-aloud.svelte.ts';
	import IconButton from './IconButton.svelte';

	/**
	 * The speaker beside a card's Close that reads it aloud (Trevor's pick, 2026-12-23: shown
	 * only once Read aloud is on in Settings > Text). A second press stops it, and so does
	 * closing the card or showing something else on it.
	 */
	interface Props {
		/** What to read; disabled while there is nothing. */
		target: HTMLElement | undefined;
		/** What the card shows now: when it changes, reading stops. */
		subject: string | undefined;
		/** Only for this player: read by a voice kept on the device, never one on a server. */
		secret?: boolean;
	}

	let { target, subject, secret = false }: Props = $props();

	const me = Symbol('read aloud');
	const on = $derived(preferences.current.readAloud);
	const reading = $derived(readAloud.reading === me);
	const voiceless = $derived(!readAloud.supported || (secret && !readAloud.ownVoice));

	$effect(() => (on ? readAloud.watchVoices() : undefined));
	$effect(() => {
		void subject;
		void on;
		return () => readAloud.stop(me);
	});
</script>

{#if on}
	<IconButton
		icon={reading ? 'soundStop' : 'sound'}
		label={reading ? t('common.stopReading') : t(voiceless ? 'common.noVoice' : 'common.readAloud')}
		disabled={!target || voiceless}
		onclick={() => {
			if (reading) readAloud.stop(me);
			else if (target) void readAloud.start(me, target, secret);
		}}
	/>
{/if}

<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import ClockInputs from './ClockInputs.svelte';

	/**
	 * The day clock's length, any the host likes (Trevor, 2026-12-18: "Clock for these games
	 * should be any amount of time deemed okay"). 0:00 is no clock.
	 */
	interface Props {
		seconds: number;
		/** The section's title, when the clock is not the day's (a word game's round). */
		title?: string;
	}
	let { seconds = $bindable(), title }: Props = $props();
</script>

<PageSection title={title ?? t('one-night.dayClock')}>
	<ClockInputs {seconds} onChange={(s) => (seconds = s)} />
</PageSection>

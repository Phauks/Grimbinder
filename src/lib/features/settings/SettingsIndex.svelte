<script lang="ts">
	import { tick } from 'svelte';
	import { locale, say } from '#lib/i18n/locale.svelte.ts';
	import { groupedSections, sectionLabel, settingsSections } from './registry.ts';
	import './sections/index.ts';
	import type { SettingEntry } from './settings-search.ts';
	import { readSettings } from './settings-search-dom.ts';

	/**
	 * Every setting, read from the sections themselves, drawn once out of sight: so a result is
	 * always what Settings shows, in the language in use. Shown by a search until `onread` has them,
	 * and again after a language change.
	 */
	let { onread }: { onread: (found: SettingEntry[]) => void } = $props();

	const sections = $derived(groupedSections(settingsSections()).flatMap((g) => g.sections));
	let host = $state<HTMLElement>();
	$effect(() => {
		void locale.current;
		const from = host;
		if (from) void tick().then(() => onread(readSettings(from)));
	});
</script>

<div class="index" hidden inert bind:this={host}>
	{#each sections as section (section.id)}
		<div data-section={section.id} data-section-label={sectionLabel(section.label, say)}>
			<section.component {...section.props} />
		</div>
	{/each}
</div>

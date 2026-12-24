<script lang="ts">
	import PackSoundList from '#lib/features/sound/PackSoundList.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { KindSectionProps } from './kind-view.ts';
	import type { SoundView } from './sound-view.svelte.ts';

	/** A sound pack's recordings on its page, each to play here, with what it plays for and its length. */
	let { view }: KindSectionProps = $props();
	const sv = $derived(view as SoundView);
	const sounds = $derived(sv.sounds);
</script>

<PageSection title={t('workshop.sounds')} count={sounds?.sounds.length ?? 0}>
	{#if !sounds}
		<NoneState icon="sound" text={t('none.sounds')} />
	{:else}
		<PackSoundList sounds={sounds.sounds} player={sv.player} />
	{/if}
</PageSection>

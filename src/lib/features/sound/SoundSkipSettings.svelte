<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import SoundTagChips from './SoundTagChips.svelte';

	/**
	 * What this device leaves out of the Storyteller's sounds (Trevor, 2026-12-24: the audio "may
	 * trigger some people"; picked "behind one row"): day and night sound as a whole, and any
	 * recording with a tag chosen here.
	 */
	let open = $state(false);
	const skipped = $derived(preferences.current.skippedSoundTags);
</script>

<SettingToggle
	label={t('settings.deviceAmbience')}
	checked={preferences.current.deviceAmbience}
	onChange={(deviceAmbience) => preferences.update({ deviceAmbience })}
/>
<SettingRow label={t('settings.skipSounds')}>
	{#snippet control(id)}
		<Button aria-describedby={id} onclick={() => (open = true)}>
			{skipped.length
				? t('settings.skipSoundsCount', { count: skipped.length })
				: t('settings.soundNone')}
		</Button>
	{/snippet}
</SettingRow>
<Dialog bind:open title={t('settings.skipSounds')}>
	<p>{t('settings.skipSoundsHelp')}</p>
	<SoundTagChips
		chosen={skipped}
		label={t('settings.skipSounds')}
		onChange={(skippedSoundTags) => preferences.update({ skippedSoundTags })}
	/>
</Dialog>

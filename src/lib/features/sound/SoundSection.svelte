<script lang="ts">
	import { MOMENT_GROUP_IDS, MOMENT_GROUPS, SOUND_OUTPUTS } from '#lib/core/sound/soundboard.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { DEFAULT_PREFERENCES, SOUND_VOLUME } from '#lib/ui/preferences.ts';
	import SettingHeading from '#lib/ui/settings/SettingHeading.svelte';
	import SettingSelect from '#lib/ui/settings/SettingSelect.svelte';
	import SettingSlider from '#lib/ui/settings/SettingSlider.svelte';
	import { callTownPush } from '#lib/features/room/call-town-push.svelte.ts';
	import RoomPushToggle from '#lib/features/room/RoomPushToggle.svelte';
	import AmbienceSettings from './AmbienceSettings.svelte';
	import MomentSoundSelect from './MomentSoundSelect.svelte';
	import { momentGroupName } from './sound-names.svelte.ts';
	import { previewSound } from './soundboard.svelte.ts';
	import SoundPacksSetting from './SoundPacksSetting.svelte';
	import SoundSkipSettings from './SoundSkipSettings.svelte';
	import SpeakerSetting from './SpeakerSetting.svelte';
	import StorytellerSoundsToggle from './StorytellerSoundsToggle.svelte';
	import VibrateToggle from './VibrateToggle.svelte';

	/**
	 * Plays the timer's sound once the volume slider rests, so a drag doesn't restart it every
	 * frame and the new level can be heard.
	 */
	let hearVolume: ReturnType<typeof setTimeout> | undefined;
	function setVolume(soundVolume: number) {
		preferences.update({ soundVolume });
		clearTimeout(hearVolume);
		hearVolume = setTimeout(() => previewSound('bell'), 300);
	}
</script>

<!-- Every sound in one place (plan U1; the full sound flow, Trevor 2026-11-19): where and how
     loud they play, then what each moment of a game plays, then day and night sound. -->
<SettingSlider
	label={t('settings.soundVolume')}
	value={preferences.current.soundVolume}
	min={SOUND_VOLUME.min}
	max={SOUND_VOLUME.max}
	step={SOUND_VOLUME.step}
	defaultValue={1}
	onChange={setVolume}
/>
<!-- Whether this phone plays the Storyteller's sounds, as a player answered on joining. -->
<StorytellerSoundsToggle />
<!-- What this device leaves out of them. -->
<SoundSkipSettings />
<!-- Which speaker every sound plays on (plan U11); Chrome and Edge on a computer only. -->
<SpeakerSetting />
<!-- Which devices in the room play every Storyteller sound (plan U10): never this one (Trevor,
     2026-10-30), so nothing gives away where the Storyteller sits. -->
<SettingSelect
	label={t('settings.soundOutput')}
	value={preferences.current.soundOutput}
	options={SOUND_OUTPUTS.map((output) => ({
		value: output,
		label: t(`settings.soundOutput.${output}`)
	}))}
	defaultValue={DEFAULT_PREFERENCES.soundOutput}
	onChange={(soundOutput) => preferences.update({ soundOutput })}
/>
<!-- One switch for every alert: the timer running out and a Back to town call. -->
<VibrateToggle />

<!-- Back to town on a player's phone while it is locked or closed (plan U12). -->
<SettingHeading title={t('room.callTown')} />
<RoomPushToggle push={callTownPush} label={t('settings.callTownPush')} />

<!-- What each moment plays, by who hears it (a sound designer's list, 2026-12-22). -->
{#each MOMENT_GROUP_IDS as group (group)}
	<SettingHeading title={momentGroupName(group)} />
	{#each MOMENT_GROUPS[group] as moment (moment)}
		<MomentSoundSelect
			{moment}
			disabled={moment === 'timeUp' && preferences.current.timerMode === 'up'}
		/>
	{/each}
{/each}

<!-- Recordings added on this device or from the Workshop (Trevor, 2026-12-18). -->
<SoundPacksSetting />

<AmbienceSettings />

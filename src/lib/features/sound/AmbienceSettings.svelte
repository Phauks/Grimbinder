<script lang="ts">
	import { ambienceMix, ambienceOptions, type AmbienceScene } from '#lib/core/sound/ambience.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { AMBIENCE_LEVEL, DEFAULT_PREFERENCES } from '#lib/ui/preferences.ts';
	import SettingHeading from '#lib/ui/settings/SettingHeading.svelte';
	import SettingSelect from '#lib/ui/settings/SettingSelect.svelte';
	import SettingSlider from '#lib/ui/settings/SettingSlider.svelte';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import { musicFor, packSoundId } from '#lib/core/sound/sound-pack.ts';
	import { previewAmbience } from './ambience.ts';
	import { soundName } from './sound-names.svelte.ts';
	import { soundPacks } from './sound-packs.svelte.ts';

	const off = $derived(!preferences.current.ambienceOn);
	const key = { night: 'nightAmbience', day: 'dayAmbience' } as const;

	/** The recordings, then the sound packs' music for the scene, and one whose pack is gone. */
	function options(scene: AmbienceScene) {
		const music = soundPacks.packs.flatMap((pack) =>
			musicFor(pack, scene).map((sound) => packSoundId(pack.id, sound.id))
		);
		const chosen = preferences.current[key[scene]];
		if (!ambienceMix(chosen) && !music.includes(chosen)) music.push(chosen);
		return [
			...ambienceOptions(scene).map((mix) => ({
				value: mix.id,
				label: mix.name,
				description: mix.place
			})),
			...music.map((id) => ({ value: id, label: soundName(id) }))
		];
	}

	function choose(scene: AmbienceScene, id: string) {
		preferences.update({ [key[scene]]: id });
		void previewAmbience(id);
	}

	/** Plays the night's recording once the level slider rests, so the new level can be heard. */
	let hearLevel: ReturnType<typeof setTimeout> | undefined;
	function setLevel(ambienceLevel: number) {
		preferences.update({ ambienceLevel });
		clearTimeout(hearLevel);
		hearLevel = setTimeout(() => void previewAmbience(preferences.current.nightAmbience), 300);
	}
</script>

<!-- Day and night sound in the room (plan U3, Trevor 2026-10-26): one recording for the night
     and one for the day, or a sound pack's music (Trevor, 2026-12-22). Every row stays in place, disabled while it is off. -->
<SettingHeading title={t('settings.ambience')} />
<SettingToggle
	label={t('settings.ambienceOn')}
	checked={preferences.current.ambienceOn}
	onChange={(ambienceOn) => preferences.update({ ambienceOn })}
/>
<SettingSlider
	label={t('settings.ambienceLevel')}
	value={preferences.current.ambienceLevel}
	min={AMBIENCE_LEVEL.min}
	max={AMBIENCE_LEVEL.max}
	step={AMBIENCE_LEVEL.step}
	defaultValue={DEFAULT_PREFERENCES.ambienceLevel}
	disabled={off}
	onChange={setLevel}
/>
{#each ['night', 'day'] as const as scene (scene)}
	<SettingSelect
		label={t(`settings.ambienceScene.${scene}`)}
		value={preferences.current[key[scene]]}
		options={options(scene)}
		defaultValue={DEFAULT_PREFERENCES[key[scene]]}
		disabled={off}
		onChange={(id) => choose(scene, id)}
	/>
{/each}

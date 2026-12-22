<script lang="ts">
	import { onMount } from 'svelte';
	import { gameCharacters } from '#lib/core/data/game-characters.ts';
	import { tileFaceOptions } from '#lib/features/setup/tile-face.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { ASSIST_CHARACTERS, ASSIST_LABELS, type AssistKey } from '#lib/ui/assistance.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { COUNTING_REMINDERS, REMINDER_REMOVALS, type Preferences } from '#lib/ui/preferences.ts';
	import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
	import type { GameSettings } from '#lib/features/game-settings/game-settings.ts';
	import BagDrawRows from '#lib/features/game-settings/BagDrawRows.svelte';
	import { loadOfficialData, officialData } from '#lib/features/characters/game-data.svelte.ts';
	import { SETUP_LOOKS } from '#lib/core/rules/game-phase.ts';
	import SettingSelect from '#lib/ui/settings/SettingSelect.svelte';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import SettingHeading from '#lib/ui/settings/SettingHeading.svelte';
	import { STORYTELLER_GROUPS } from './storyteller-groups.ts';

	/**
	 * One game's own settings, in its own Settings tab (Trevor picked A, 2026-12-18: "allow games
	 * to get their own settings tab"): its night, setup, bag draw, day and reminder settings,
	 * kept for that game alone. Help that works from characters the game doesn't have is left
	 * out, so Werewolf has no Savant switch.
	 */
	let { game }: { game: string } = $props();

	onMount(() => void loadOfficialData());
	const prefs = $derived(preferences.forGame(game));
	const settings = $derived(gameSettings.defaultsOf(game));
	const assistance = $derived(prefs.assistance);
	const update = (change: Partial<Preferences>) => preferences.updateGame(game, change);
	const setDefault = (change: Partial<GameSettings>) => gameSettings.setDefaultFor(game, change);

	/** The game's characters' ids, once the characters have loaded. */
	const characterIds = $derived.by(() => {
		const data = officialData.current;
		return data ? new Set(gameCharacters(game, data).map((c) => c.id as string)) : undefined;
	});
	/** Help this game can use: every kind, but that tied to characters it doesn't have. */
	const shown = (keys: readonly AssistKey[]) =>
		keys.filter((key) => {
			const needs = ASSIST_CHARACTERS[key];
			return !needs || !characterIds || needs.some((id) => characterIds.has(id));
		});
</script>

<!-- The game's own settings, under plain headings so the list scans (Trevor, 2026-10-17). -->
{#snippet toggle(key: AssistKey)}
	<SettingToggle
		label={ASSIST_LABELS[key].label}
		description={ASSIST_LABELS[key].description}
		checked={key === 'trackNominations' ? settings.trackNominations : assistance[key]}
		onChange={(checked) =>
			key === 'trackNominations'
				? setDefault({ trackNominations: checked })
				: update({ assistance: { ...assistance, [key]: checked } })}
	/>
{/snippet}

<SettingHeading title={t('settings.groupNight')} first />
{#each shown(STORYTELLER_GROUPS.night) as key (key)}{@render toggle(key)}{/each}

<!-- Setup: how game modes are described (Trevor, 2026-11-06: moved out of Bag draw). -->
<SettingHeading title={t('settings.groupSetupPhase')} />
<SettingToggle
	label={t('settings.ownWording')}
	description={t('settings.ownWordingHelp')}
	checked={prefs.ownWording}
	onChange={(ownWording) => update({ ownWording })}
/>

<SettingHeading title={t('settings.groupSetup')} />
<!-- What face-down bag tiles show (Trevor, 2026-10-16: a dropdown, not a switch). -->
<SettingSelect
	label={t('settings.tileLabels')}
	value={prefs.tileFace}
	options={tileFaceOptions()}
	defaultValue="numbers"
	onChange={(tileFace) => update({ tileFace })}
/>
<BagDrawRows values={settings} onChange={setDefault} />

<SettingHeading title={t('settings.groupDay')} />
{#each shown(STORYTELLER_GROUPS.day) as key (key)}{@render toggle(key)}{/each}

<!-- What only changes players' screens (2026-12-22), as Game settings' own tab. -->
<SettingHeading title={t('settings.groupPhones')} />
<SettingToggle
	label={t('day.dayForPlayers')}
	description={t('day.dayForPlayersHelp')}
	checked={settings.dayForPlayers}
	onChange={(dayForPlayers) => setDefault({ dayForPlayers })}
/>
<SettingSelect
	label={t('day.setupForPlayers')}
	value={settings.setupForPlayers}
	options={SETUP_LOOKS.map((value) => ({ value, label: t(`day.setupForPlayers.${value}`) }))}
	defaultValue="candles"
	onChange={(setupForPlayers) => setDefault({ setupForPlayers })}
/>

<!-- Reminders going on and coming off the board, at any time of day (Trevor, 2026-11-06). -->
<SettingHeading title={t('settings.groupReminders')} />
<!-- Reminders that run out at dawn or dusk (Trevor, 2026-11-03: off by default). -->
<SettingSelect
	label={t('settings.reminderRemoval')}
	description={t('settings.reminderRemovalHelp')}
	value={prefs.reminderRemoval}
	options={REMINDER_REMOVALS.map((value) => ({
		value,
		label: t(`settings.reminderRemoval.${value}`)
	}))}
	defaultValue="off"
	onChange={(reminderRemoval) => update({ reminderRemoval })}
/>
<!-- Day and night counters and number tokens that count up (plan M53, Trevor 2026-11-04). -->
<SettingSelect
	label={t('settings.countingReminders')}
	description={t('settings.countingRemindersHelp')}
	value={prefs.countingReminders}
	options={COUNTING_REMINDERS.map((value) => ({
		value,
		label: t(`settings.countingReminders.${value}`)
	}))}
	defaultValue="off"
	onChange={(countingReminders) => update({ countingReminders })}
/>
{#each shown(STORYTELLER_GROUPS.reminders) as key (key)}{@render toggle(key)}{/each}

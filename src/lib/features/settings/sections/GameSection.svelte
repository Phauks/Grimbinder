<script lang="ts">
	import { onMount } from 'svelte';
	import { gameFeatures } from '#lib/core/data/ruleset/features.ts';
	import { rulesetById } from '#lib/core/data/ruleset/index.ts';
	import { gameCharacters } from '#lib/core/data/game-characters.ts';
	import { tileFaceOptions } from '#lib/features/setup/tile-face.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { ASSIST_LABELS, ASSIST_RULES, type AssistKey } from '#lib/ui/assistance.ts';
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
	import { ASSIST_NEEDS, STORYTELLER_GROUPS } from './storyteller-groups.ts';

	/**
	 * One game's own settings, in its own Settings tab (Trevor picked A, 2026-12-18: "allow games
	 * to get their own settings tab"): its night, setup, bag draw, day and reminder settings,
	 * kept for that game alone. Help that works from characters the game doesn't have is left
	 * out, so Werewolf has no switch for two statements.
	 */
	let { game }: { game: string } = $props();

	onMount(() => void loadOfficialData());
	const prefs = $derived(preferences.forGame(game));
	const settings = $derived(gameSettings.defaultsOf(game));
	const assistance = $derived(prefs.assistance);
	const update = (change: Partial<Preferences>) => preferences.updateGame(game, change);
	const setDefault = (change: Partial<GameSettings>) => gameSettings.setDefaultFor(game, change);

	/** The game's characters, once they have loaded. */
	const characters = $derived(officialData.current && gameCharacters(game, officialData.current));
	/** What the game has; nothing is left out of a game this device can't read. */
	const features = $derived.by(() => {
		const ruleset = rulesetById(game);
		return ruleset && gameFeatures(ruleset);
	});
	const nights = $derived(features?.has('night') ?? true);
	/** Help this game can use: every kind, but that tied to characters or parts it doesn't have. */
	const shown = (keys: readonly AssistKey[]) =>
		keys.filter((key) => {
			const needs = ASSIST_NEEDS[key];
			if (needs && features && !features.has(needs)) return false;
			if (!characters || !(key in ASSIST_RULES)) return true;
			const rule = ASSIST_RULES[key as keyof typeof ASSIST_RULES];
			return characters.some((c) => c.rules?.[rule]);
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

{#if nights}
	<SettingHeading title={t('settings.groupNight')} first />
	{#each shown(STORYTELLER_GROUPS.night) as key (key)}{@render toggle(key)}{/each}
{/if}

<SettingHeading title={t('settings.groupSetup')} first={!nights} />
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
<!-- With the night's switches where there is a night, as cards are shown then. -->
{#if !nights}{@render toggle('characterTokens')}{/if}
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

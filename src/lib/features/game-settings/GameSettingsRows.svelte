<script lang="ts">
	import TimerLengthRow from '#lib/features/day/TimerLengthRow.svelte';
	import TimerShowTime from '#lib/features/day/TimerShowTime.svelte';
	import { SETUP_LOOKS } from '#lib/core/rules/game-phase.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { ASSIST_LABELS } from '#lib/ui/assistance.ts';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import SettingSelect from '#lib/ui/settings/SettingSelect.svelte';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { phoneVotesOn } from '#lib/features/nomination-vote/phone-votes.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import BagDrawRows from './BagDrawRows.svelte';
	import { gameSettings } from './game-settings.svelte.ts';

	/**
	 * One game's settings (Trevor, 2026-10-28), the same rows in the start flow's Game settings
	 * step and in the board's Game settings: each changes this game only. Settings › each game's tab
	 * holds the same rows as the default for new games. Day, Players' phones and Bag draw
	 * are tabs, so the dialog fits a phone without a long scroll (Trevor, 2026-10-29) and what
	 * only changes players' screens is apart from what changes the game (2026-12-22).
	 */
	let { gameId }: { gameId: string } = $props();

	const values = $derived(gameSettings.of(gameId));
	/** The open game's room: whether its spectators may message (Trevor, 2026-11-16: in Game settings). */
	const host = roomHost();
	const call = gameCallOf();
	type Tab = 'day' | 'phones' | 'bag';
	const tabs: { value: Tab; label: string }[] = [
		{ value: 'day', label: t('settings.groupDay') },
		{ value: 'phones', label: t('settings.groupPhones') },
		{ value: 'bag', label: t('settings.groupSetup') }
	];
	let tab = $state<Tab>('day');
</script>

<Tabs bind:value={tab} label={t('setup.gameSettings')} {tabs} steady>
	{#snippet panel(shown)}
		<div class="rows">
			{#if shown === 'day'}
				<SettingToggle
					label={ASSIST_LABELS.trackNominations.label}
					description={ASSIST_LABELS.trackNominations.description}
					checked={values.trackNominations}
					onChange={(trackNominations) => gameSettings.set(gameId, { trackNominations })}
				/>
				<TimerLengthRow game />
			{:else if shown === 'phones'}
				<SettingToggle
					label={t('day.dayForPlayers')}
					description={t('day.dayForPlayersHelp')}
					checked={values.dayForPlayers}
					onChange={(dayForPlayers) => gameSettings.set(gameId, { dayForPlayers })}
				/>
				<TimerShowTime game />
				<!-- Off until the game has a room, as the spectators' row below is. -->
				<SettingToggle
					label={t('nomination-vote.setting')}
					description={t('nomination-vote.settingHelp')}
					checked={phoneVotesOn(gameId, call)}
					disabled={!host.code}
					onChange={(phoneVotes) => gameSettings.set(gameId, { phoneVotes })}
				/>
				<SettingSelect
					label={t('day.setupForPlayers')}
					value={values.setupForPlayers}
					options={SETUP_LOOKS.map((value) => ({
						value,
						label: t(`day.setupForPlayers.${value}`)
					}))}
					defaultValue="candles"
					onChange={(setupForPlayers) => gameSettings.set(gameId, { setupForPlayers })}
				/>
				<!-- Off until the game has a room, so the row never appears later and moves the others. -->
				<SettingToggle
					label={t('room.spectators.mayMessage')}
					checked={!host.inbox.spectatorsMuted}
					disabled={!host.code}
					onChange={(on) => host.inbox.allowSpectators(on)}
				/>
				<SettingToggle
					label={t('room.waiting.setting')}
					description={t('room.waiting.settingHelp')}
					checked={host.waiting.on}
					disabled={host.status !== 'open'}
					onChange={(on) => host.waiting.set(on)}
				/>
			{:else}
				<BagDrawRows {values} onChange={(change) => gameSettings.set(gameId, change)} />
			{/if}
		</div>
	{/snippet}
</Tabs>

<style>
	.rows {
		display: grid;
	}
</style>

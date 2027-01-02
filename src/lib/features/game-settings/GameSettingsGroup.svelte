<script lang="ts">
	import TimerLengthRow from '#lib/features/day/TimerLengthRow.svelte';
	import TimerShowTime from '#lib/features/day/TimerShowTime.svelte';
	import { SETUP_LOOKS } from '#lib/core/rules/game-phase.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { ASSIST_LABELS } from '#lib/ui/assistance.ts';
	import SettingSelect from '#lib/ui/settings/SettingSelect.svelte';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { phoneVotesOn } from '#lib/features/nomination-vote/phone-votes.ts';
	import OpenWithTown from '#lib/features/nomination-vote/OpenWithTown.svelte';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import { featuresHere } from '#lib/features/reference/game-words.svelte.ts';
	import BagDrawRows from './BagDrawRows.svelte';
	import { gameSettings } from './game-settings.svelte.ts';
	import StandInToggle from './StandInToggle.svelte';
	import type { SettingsGroup } from './settings-groups.ts';

	/**
	 * One group of a game's settings: a tab of Game settings (GameSettingsRows), or a window from
	 * the pane's Session (Trevor, 2027-01-01). Day and votes is how the game plays; Who can come
	 * in is its online room's.
	 */
	interface Props {
		gameId: string;
		group: SettingsGroup;
		/** The game has begun, so what shows before it has no row. */
		started?: boolean;
	}
	let { gameId, group, started = false }: Props = $props();

	const values = $derived(gameSettings.of(gameId));
	/** The open game's room: whether spectators may join (2026-12-23) and message (Trevor, 2026-11-16). */
	const host = roomHost();
	const call = gameCallOf();
	/** Only what this game has (Trevor, 2027-01-02). */
	const features = $derived(featuresHere());
</script>

<div class="rows">
	{#if group === 'day'}
		<TimerLengthRow game />
		<TimerShowTime game />
		{#if features.has('nominations')}
			<SettingToggle
				label={ASSIST_LABELS.trackNominations.label}
				description={ASSIST_LABELS.trackNominations.description}
				checked={values.trackNominations}
				onChange={(trackNominations) => gameSettings.set(gameId, { trackNominations })}
			/>
		{/if}
		{#if features.has('vote')}
			<!-- Off until the game has a room, as the spectators' rows below are. -->
			<SettingToggle
				label={t('nomination-vote.setting')}
				description={t('nomination-vote.settingHelp')}
				checked={phoneVotesOn(gameId, call)}
				disabled={!host.code}
				onChange={(phoneVotes) => gameSettings.set(gameId, { phoneVotes })}
			/>
			<OpenWithTown game />
		{/if}
		<SettingToggle
			label={t('day.dayForPlayers')}
			description={t('day.dayForPlayersHelp')}
			checked={values.dayForPlayers}
			onChange={(dayForPlayers) => gameSettings.set(gameId, { dayForPlayers })}
		/>
		{#if !started}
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
		{/if}
	{:else if group === 'room'}
		<!-- Off until the game has a room, so no row appears later and moves the others. -->
		<SettingToggle
			label={t('room.waiting.setting')}
			description={t('room.waiting.settingHelp')}
			checked={host.waiting.on}
			disabled={host.status !== 'open'}
			onChange={(on) => host.waiting.set(on)}
		/>
		<SettingToggle
			label={t('room.spectators.mayJoin')}
			checked={host.spectators.allowed}
			disabled={!host.code}
			onChange={(on) => host.spectators.set(on)}
		/>
		<SettingToggle
			label={t('room.spectators.mayMessage')}
			checked={!host.inbox.spectatorsMuted}
			disabled={!host.code}
			onChange={(on) => host.inbox.allowSpectators(on)}
		/>
		<SettingToggle
			label={t('room.follow.setting')}
			description={t('room.follow.settingHelp')}
			checked={host.spectators.mayFollow}
			disabled={host.status !== 'open' || !!values.slow}
			onChange={(on) => host.spectators.allowFollowing(on)}
		/>
		<StandInToggle {gameId} />
	{:else}
		<BagDrawRows {values} onChange={(change) => gameSettings.set(gameId, change)} />
	{/if}
</div>

<style>
	.rows {
		display: grid;
	}
</style>

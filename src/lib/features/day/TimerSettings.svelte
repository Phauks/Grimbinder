<script lang="ts">
	import {
		DAY_SECONDS_PER_ALIVE,
		DAY_SECONDS_PER_ALIVE_CHOICES
	} from '#lib/core/rules/day/day-timer.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
	import MomentSoundSelect from '#lib/features/sound/MomentSoundSelect.svelte';
	import VibrateToggle from '#lib/features/sound/VibrateToggle.svelte';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import SettingSelect from '#lib/ui/settings/SettingSelect.svelte';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import TimerShowTime from './TimerShowTime.svelte';
	import { liveDayTimer } from './day-timer.svelte.ts';
	import { canKeepAwake } from './timer-wake-lock.ts';

	/**
	 * What is behind the day timer's cog (Trevor picked B, 2026-12-23): the choices made once, off
	 * the screen that is used all game. The time per player is this game's own, like the timer's
	 * Length, and means nothing while Length is a number of minutes.
	 */
	let { alive }: { alive: number } = $props();
	const { timerPerPlayer, timerMinutes } = $derived(gameSettings.current);
	/** A stopwatch has no end, so no sound for it. */
	const soundOff = $derived(preferences.current.timerMode === 'up');
</script>

<div data-testid="timer-settings">
	<SettingSelect
		label={t('day.timerPerPlayer')}
		value={String(timerPerPlayer)}
		options={DAY_SECONDS_PER_ALIVE_CHOICES.map((count) => ({
			value: String(count),
			label: t('day.timerSeconds', { count })
		}))}
		defaultValue={String(DAY_SECONDS_PER_ALIVE)}
		disabled={timerMinutes > 0}
		onChange={(value) => {
			gameSettings.set(gameSettings.gameId, { timerPerPlayer: Number(value) });
			liveDayTimer.relength(alive);
		}}
	/>
	<TimerShowTime game />
	<!-- Time is up's sound, as in Settings > Sound (Trevor, 2026-11-19); None is silent. -->
	<MomentSoundSelect moment="timeUp" disabled={soundOff} preview={false} />
	<VibrateToggle />
	<!-- The screen stays on while the timer runs (Trevor, 2026-10-19), so it can be followed
	     on a phone that would otherwise lock. Off and disabled, with why, where unsupported. -->
	<SettingToggle
		label={t('day.timerKeepAwake')}
		description={canKeepAwake() ? undefined : t('day.timerKeepAwakeUnavailable')}
		checked={canKeepAwake() && preferences.current.timerKeepAwake}
		disabled={!canKeepAwake()}
		onChange={(on) => liveDayTimer.setKeepAwake(on)}
	/>
</div>

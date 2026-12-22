<script lang="ts">
	import {
		DAY_SECONDS_PER_ALIVE,
		DAY_SECONDS_PER_ALIVE_CHOICES,
		DAY_TIMER_MINUTES_CHOICES
	} from '#lib/core/rules/day/day-timer.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
	import SettingSelect from '#lib/ui/settings/SettingSelect.svelte';

	/**
	 * How long the day timer starts at: so many seconds for each living player (Trevor,
	 * 2026-10-19: default 30), or a fixed number of minutes (2026-12-22). One row for Settings ›
	 * Hosting and the timer's own sheet. An untouched timer follows it at once. A game keeps its
	 * own (game-settings.ts): the timer's sheet and Game settings change only that game (`game`),
	 * Settings the default for new games too.
	 */
	let { game = false }: { game?: boolean } = $props();
	const { timerPerPlayer, timerMinutes } = $derived(gameSettings.current);
	const options = $derived([
		...DAY_SECONDS_PER_ALIVE_CHOICES.map((count) => ({
			value: `each:${count}`,
			label: t('day.timerLengthEach', { count })
		})),
		...DAY_TIMER_MINUTES_CHOICES.map((count) => ({
			value: `minutes:${count}`,
			label: t('day.timerLengthMinutes', { count })
		}))
	]);
	function change(value: string) {
		const [kind, count] = value.split(':');
		const length =
			kind === 'each'
				? { timerPerPlayer: Number(count), timerMinutes: 0 }
				: { timerMinutes: Number(count) };
		if (game) gameSettings.set(gameSettings.gameId, length);
		else gameSettings.setDefault(length);
	}
</script>

<SettingSelect
	label={t('day.timerLength')}
	value={timerMinutes ? `minutes:${timerMinutes}` : `each:${timerPerPlayer}`}
	{options}
	defaultValue={`each:${DAY_SECONDS_PER_ALIVE}`}
	onChange={change}
/>

<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';

	/**
	 * Whether players' phones and the Public Town show the day timer's time beside its sun
	 * (Trevor, 2026-12-23: "Time showing should be a storyteller toggle"). One row for the
	 * timer's own settings and Game settings, which change that game only (`game`), and for
	 * Settings › Hosting, which sets the default for new games too.
	 */
	let { game = false }: { game?: boolean } = $props();
	function change(timerShowTime: boolean) {
		if (game) gameSettings.set(gameSettings.gameId, { timerShowTime });
		else gameSettings.setDefault({ timerShowTime });
	}
</script>

<SettingToggle
	label={t('day.timerShowTime')}
	description={t('day.timerShowTimeWhere')}
	checked={gameSettings.current.timerShowTime}
	onChange={change}
/>

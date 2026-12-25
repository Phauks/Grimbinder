<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';

	/**
	 * Whether calling the town, as the day timer does when it ends, opens nominations on players'
	 * devices by itself (Trevor, 2026-12-24: "may be tied to a timer, day timer"). One row for Game
	 * settings, which changes that game only (`game`), and Settings › Hosting, which sets the
	 * default for new games too.
	 */
	let { game = false }: { game?: boolean } = $props();
	function change(nominationsWithTown: boolean) {
		if (game) gameSettings.set(gameSettings.gameId, { nominationsWithTown });
		else gameSettings.setDefault({ nominationsWithTown });
	}
</script>

<SettingToggle
	label={t('nomination-vote.withTown')}
	description={t('nomination-vote.withTownHelp')}
	checked={gameSettings.current.nominationsWithTown}
	onChange={change}
/>

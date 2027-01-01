<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import { gameSettings } from './game-settings.svelte.ts';

	/**
	 * Whether the players may choose someone to run an online game once its Storyteller has been
	 * away for a few minutes (plan M232, core/sync/room-stand-in.ts). One row for Game settings,
	 * which changes that game only (`gameId`), and Settings › Hosting, for new
	 * games and the one the room is playing.
	 * A slow game says so with its days, and one the app runs has nobody to replace.
	 */
	let { gameId }: { gameId?: string } = $props();
	const values = $derived(gameId ? gameSettings.of(gameId) : gameSettings.current);
	const fixed = $derived(!!gameId && (values.narrated || !!values.slow));
	const on = $derived(values.slow ? !!values.slow.standIn : values.standIn && !values.narrated);
	function change(standIn: boolean) {
		if (gameId) gameSettings.set(gameId, { standIn });
		else gameSettings.setStandIn(standIn);
	}
</script>

<SettingToggle
	label={t('slow.standIn')}
	description={t('room.standIn.settingHelp')}
	checked={fixed ? on : values.standIn}
	disabled={fixed}
	onChange={change}
	testid="stand-in-setting"
/>

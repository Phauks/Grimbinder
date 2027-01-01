<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import GameSettingsGroup from './GameSettingsGroup.svelte';
	import { settingsGroups, type SettingsGroup } from './settings-groups.ts';

	/**
	 * One game's settings on Character selection (Trevor, 2026-10-28): each changes this game
	 * only. Settings › each game's tab holds the same rows as the default for new games, and the
	 * board's pane has its day and its room as windows from Session. Tabs, so the dialog fits a phone
	 * without a long scroll (Trevor, 2026-10-29).
	 */
	let { gameId }: { gameId: string } = $props();

	let tab = $state<SettingsGroup>('day');
</script>

<Tabs bind:value={tab} label={t('setup.gameSettings')} tabs={settingsGroups()} steady>
	{#snippet panel(shown)}
		<GameSettingsGroup {gameId} group={shown} />
	{/snippet}
</Tabs>

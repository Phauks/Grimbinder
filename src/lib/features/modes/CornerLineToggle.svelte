<script lang="ts">
	import type { CornerLine } from '#lib/core/sync/corner-lines.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import { cornerLineLabel } from './corner-line-labels.ts';

	/**
	 * One line of the game's info on the board as a setting (Trevor, 2026-10-24), in Theme >
	 * Board. Under its Game info on the board heading the name alone,
	 * no "on the board" (Trevor, 2026-10-27: "since it is implied").
	 */
	interface Props {
		line: CornerLine;
	}

	let { line }: Props = $props();
</script>

<SettingToggle
	label={cornerLineLabel(line)}
	checked={preferences.current.cornerLines[line]}
	onChange={(on) =>
		preferences.update({ cornerLines: { ...preferences.current.cornerLines, [line]: on } })}
/>

<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { settingsDialog } from './settings-dialog.svelte.ts';

	/** A page that opens Settings, at `section` if one is named; closing it returns home. */
	let { section = null }: { section?: string | null } = $props();

	let shown = $state(false);
	onMount(async () => {
		// Wait a tick so the layout's SettingsModal has mounted and sees the change.
		await tick();
		settingsDialog.show(section);
		shown = true;
	});
	$effect(() => {
		if (shown && !settingsDialog.open) void goto(resolve('/'), { replaceState: true });
	});
</script>

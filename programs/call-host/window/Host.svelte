<script lang="ts">
	import '#lib/ui/base.css';
	import HostWindow from '#lib/features/call-host/HostWindow.svelte';
	import { hears, newHostState, parseEngineLine } from '#lib/features/call-host/host-state.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { readStoredText, writeStoredText } from '#lib/ui/stored.ts';
	import { applyAppearance } from '#lib/ui/themes/apply.ts';
	import { engineLines, tellEngine } from './engine.ts';

	const AWAKE_KEY = 'grim-games:call-host-awake:v1';

	let host = $state.raw(newHostState());
	let awake = $state(readStoredText(AWAKE_KEY) !== 'off');

	applyAppearance(preferences.theme, preferences.current);
	void engineLines((line) => {
		const event = parseEngineLine(line);
		if (event) host = hears(host, event);
	});
	// The engine starts with it on.
	if (readStoredText(AWAKE_KEY) === 'off') tellEngine('awake', false);

	function keepAwake(on: boolean): void {
		awake = on;
		writeStoredText(AWAKE_KEY, on ? undefined : 'off');
		tellEngine('awake', on);
	}
</script>

<HostWindow {host} {awake} onAwake={keepAwake} onMove={() => tellEngine('stop')} />

<style>
	/* The window is its own size: no room kept for a scrollbar that never comes. */
	:global(html) {
		scrollbar-gutter: auto;
	}
</style>

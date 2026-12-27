<script lang="ts">
	import '#lib/ui/base.css';
	import AskWindow from '#lib/features/call-host/AskWindow.svelte';
	import HostWindow from '#lib/features/call-host/HostWindow.svelte';
	import { hears, newHostState, parseEngineLine } from '#lib/features/call-host/host-state.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { readStoredText, writeStoredText } from '#lib/ui/stored.ts';
	import { applyAppearance } from '#lib/ui/themes/apply.ts';
	import { engineLines, keepAwake, sayNo, sayYes, stopCall, type Question } from './engine.ts';

	const AWAKE_KEY = 'grim-games:call-host-awake:v1';

	let host = $state.raw(newHostState());
	let question = $state.raw<Question | null>(null);
	let awake = $state(readStoredText(AWAKE_KEY) !== 'off');

	applyAppearance(preferences.theme, preferences.current);
	engineLines(
		(line) => {
			const event = parseEngineLine(line);
			if (event) host = hears(host, event);
		},
		(asked) => (question = asked)
	);
	// The engine starts with it on.
	if (readStoredText(AWAKE_KEY) === 'off') void keepAwake(false);

	function answer(yes: boolean): void {
		void (yes && question ? sayYes(question.id) : sayNo());
		question = null;
	}
	function onAwake(on: boolean): void {
		awake = on;
		writeStoredText(AWAKE_KEY, on ? undefined : 'off');
		void keepAwake(on);
	}
</script>

{#if question}
	<AskWindow code={question.code} instead={question.instead} onAnswer={answer} />
{:else}
	<HostWindow {host} {awake} {onAwake} onMove={() => void stopCall()} />
{/if}

<style>
	/* The window is its own size: no room kept for a scrollbar that never comes. */
	:global(html) {
		scrollbar-gutter: auto;
	}
</style>

<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { describeThrown } from '#lib/features/errors/app-error.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { onMount, tick } from 'svelte';
	import { useGameWords } from '#lib/features/reference/game-words.svelte.ts';
	import { characterReference } from '#lib/core/rules/reference.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import LabDock from '#lib/features/character-lab/LabDock.svelte';
	import LabPanel from '#lib/features/character-lab/LabPanel.svelte';
	import LabSelect from '#lib/features/character-lab/LabSelect.svelte';
	import { LabSession } from '#lib/features/character-lab/lab-session.svelte.ts';
	import { provideCharacters } from '#lib/features/characters/character-context.ts';
	import LabFrame from '#lib/features/character-lab/LabFrame.svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import Page from '#lib/ui/layout/Page.svelte';
	import CharacterReference from './CharacterReference.svelte';

	let error = $state<string>();

	// The Character Lab is this page, for everyone (plans M45, M47): pick the core character
	// with + on the left, and test it against each of its jinx partners on the right. Empty
	// until one is picked (Trevor, 2026-11-05: "Just allow setting what the core one is on the
	// left side, start empty").
	const session = new LabSession();
	/** The chosen game's characters, with this device's custom ones for it (plan M63). */
	const data = $derived(session.data);
	// The game's own words for its types (Trevor, 2026-12-18: the analyzer chooses its game).
	useGameWords(() => session.ruleset);

	// Built at runtime from the same data and rules code the app uses.
	const entries = $derived(data ? characterReference(data) : []);
	/** CSS pixels: the frame's border (DeviceFrame's inset), its gap from the bar, and a floor. */
	const FRAME_EDGE = 6;
	const FRAME_GAP = 16;
	const MIN_SIDE = 280;
	/** A computer window: the lab and its game on the right of the table. */
	const computer = new MediaQuery('min-width: 75rem', false);
	let phoneWidth = $state(0);
	let windowHeight = $state(0);
	let dockHeight = $state(0);
	/**
	 * On a phone or tablet the game is this device's own screen, upright as it is held and as
	 * wide as the page (Trevor, 2026-11-06: "forcing a horizontal game for a phone ... Should
	 * size correctly"), and short enough to sit whole above the Lab bar. Less the frame's
	 * border, so the game lays out at its true size.
	 */
	const thisScreen = $derived({
		id: 'this-device',
		name: t('lab.storyteller'),
		width: Math.max(phoneWidth - FRAME_EDGE, MIN_SIDE),
		height: Math.max(windowHeight - dockHeight - FRAME_GAP, MIN_SIDE)
	});
	// Badges draw a custom character by its own name and icon.
	provideCharacters(() => data?.byId);

	onMount(async () => {
		try {
			session.official = await loadOfficialData();
		} catch (e) {
			// Shown in place below, so no corner card as well.
			error = describeThrown(e).message;
			reportError(e, { area: 'reference', notify: false });
			return;
		}
		// A link to one character (#witch, from a bug report) makes it the core one.
		const id = decodeURIComponent(location.hash.slice(1));
		if (id && session.data?.byId.has(id)) {
			if (session.core !== id) session.setCore(id);
			await tick();
			// After the frame that lays out the lab beside the table, so the row stays put.
			requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
		}
	});
</script>

<svelte:window bind:innerHeight={windowHeight} />

<!-- The whole window (Trevor, 2026-11-05: "you can expand to use more space"). -->
<Page title={t('reference.title')} wide>
	<ErrorBoundary area="reference">
		{#if error}
			<p role="alert">{t('reference.loadError', { error })}</p>
		{:else if !data}
			<!-- Reserved space while the data loads, so nothing below jumps. -->
			<div class="loading" aria-busy="true">{t('reference.loading')}</div>
		{:else}
			<div class="characters" class:with-lab={computer.current}>
				<div class="table-area">
					<LabSelect {session} />
					{#if session.core}<CharacterReference {entries} core={session.core} />{/if}
					{#if !computer.current}
						<!-- A phone shows the game under the table, on this page (Trevor, 2026-11-06:
						     "loads game on another page ... only to show it beneath"). -->
						<div class="phone-game" bind:clientWidth={phoneWidth}>
							<LabFrame {session} device={thisScreen} room={phoneWidth} reveal />
						</div>
					{/if}
				</div>
				{#if computer.current}
					<aside class="lab-side"><LabPanel {session} frame /></aside>
				{/if}
			</div>
			{#if !computer.current}<LabDock {session} bind:height={dockHeight} />{/if}
		{/if}
	</ErrorBoundary>
</Page>

<style>
	.characters {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
	}
	/* The table on the left, the lab and its game on the right, in view while the table scrolls. */
	.characters.with-lab {
		/* The game square stays short enough to leave room under it for its settings, and the
		   table takes the rest of a wide window (Trevor, 2026-11-05: "expand to use more space"). */
		grid-template-columns: minmax(0, 1fr) min(50%, 60dvh);
		align-items: start;
	}
	.table-area {
		display: grid;
		/* Its width comes from the page, never from the game frame under the table. */
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: var(--space-2);
		min-width: 0;
	}
	.phone-game {
		min-width: 0;
		contain: inline-size;
	}
	.lab-side {
		position: sticky;
		top: calc(var(--app-top) + var(--space-2));
		max-height: calc(100dvh - var(--app-top) - var(--space-4));
		overflow-y: auto;
		min-width: 0;
	}
	.loading {
		min-height: 100dvh;
		color: var(--on-surface-muted);
	}
</style>

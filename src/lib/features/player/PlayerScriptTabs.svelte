<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { Snippet } from 'svelte';
	import type { LoadedScript } from '#lib/core/data/index.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { gameHasNights, phaseTab } from '#lib/features/reference/game-words.svelte.ts';
	import PlayerSheet from './PlayerSheet.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import { besidePlacement, rootRem } from '#lib/ui/layout/beside.ts';
	import { playerSettings } from './player-settings.svelte.ts';
	import type { PublicRule } from '#lib/core/sync/public-projection.ts';
	import type { TravellerInPlay } from './travellers-in-play.ts';

	/**
	 * The players' Script and Night tabs as one component: /play shows it, and so does the
	 * board's Script button, so the Storyteller sees exactly what players see (Trevor,
	 * 2026-10-18). Notes are each player's own, so only /play adds that tab.
	 */
	interface Props {
		script: LoadedScript;
		/** Seats at the table; highlights that column of the Players breakdown. */
		players?: number;
		/** Characters on seats, in a game: Travellers start closed when none plays. */
		inPlay?: readonly string[];
		/** Travellers the town knows are in play, with their players. */
		travellers?: readonly TravellerInPlay[];
		/** The game mode and special rules, listed under Jinxes. */
		rules?: readonly PublicRule[];
		/** The Fabled and Loric in play, announced to the town. */
		ruleCharacters?: readonly string[];
		/** The town as the table knows it, from the live room (/play only). */
		grim?: Snippet;
		/** The player's own Notes tab (/play only). */
		notes?: Snippet;
		tab?: string;
	}

	let {
		script,
		players,
		inPlay,
		travellers,
		rules,
		ruleCharacters,
		grim,
		notes,
		tab = $bindable('script')
	}: Props = $props();

	/*
	 * Notes beside the chosen tab (plan E3, Trevor 2026-11-12: "Notes and grim or script at
	 * the same time"): a column on the right where the screen is wide (a desktop, a tablet on
	 * its side), under the tab on an upright tablet. A phone has room for neither (the mockups
	 * in /mnt/project-files/notes-beside/), so there Notes stay a tab of their own.
	 */
	let width = $state(0);
	let height = $state(0);
	const beside = $derived(notes ? besidePlacement(width, height, rootRem()) : undefined);
	const notesOpen = $derived(!!beside && playerSettings.current.notesBeside);
	// Notes chosen as a tab, then the screen widens (a tablet turned): they move beside it.
	$effect(() => {
		if (beside && tab === 'notes') {
			tab = 'script';
			playerSettings.update({ notesBeside: true });
		}
	});

	const tabs = $derived([
		{ value: 'script', label: t('player.tab.script'), icon: 'script' as const },
		...(gameHasNights()
			? [{ value: 'night', label: phaseTab('night'), icon: 'night' as const }]
			: []),
		...(grim ? [{ value: 'grim', label: t('player.tab.grim'), icon: 'grimoire' as const }] : []),
		...(notes && !beside
			? [{ value: 'notes', label: t('player.tab.notes'), icon: 'notes' as const }]
			: [])
	]);
</script>

<!-- A bar along the bottom with an icon over each tab (Trevor, 2026-10-31: "looks better than
     loose text above the sections"). -->
<svelte:window bind:innerHeight={height} />

<div class="tabs" bind:clientWidth={width}>
	<Tabs
		bind:value={tab}
		label={t('player.title')}
		{tabs}
		placement="bottom"
		toggle={beside && notes
			? {
					label: t('player.tab.notes'),
					icon: 'notes',
					pressed: notesOpen,
					onToggle: () => playerSettings.update({ notesBeside: !notesOpen })
				}
			: undefined}
		aside={beside && notes ? { content: besideNotes, placement: beside } : undefined}
	>
		{#snippet panel(value)}
			<div class="panel">
				<!-- A crash in one tab replaces only that tab. -->
				<ErrorBoundary area="play">
					{#if value === 'script' || value === 'night'}
						<PlayerSheet
							view={value}
							{script}
							{players}
							{inPlay}
							{travellers}
							{rules}
							{ruleCharacters}
						/>
					{:else if value === 'grim' && grim}
						{@render grim()}
					{:else if value === 'notes' && notes}
						<!-- The Script and Night tabs' inset, so every tab's sections line up (Trevor,
					     2026-10-27: "All these seem to use different indents"). -->
						<div class="inset">{@render notes()}</div>
					{/if}
				</ErrorBoundary>
			</div>
		{/snippet}
	</Tabs>
</div>

{#snippet besideNotes()}
	<div class="inset beside">{@render notes?.()}</div>
{/snippet}

<style>
	/* Beside a tab, the notes keep inside their own column. */
	.inset.beside {
		margin-inline: 0;
	}
	/* The sheet's own padding gives the room under the tabs. */
	.panel {
		padding-top: 0;
	}
	/* Padded as the sheets are (PlayerSheet), so every tab's sections line up, and out into the
	   page's gutter as they are. Every page gutter is at least --space-4, so nothing scrolls
	   sideways. */
	.inset {
		padding: var(--space-3);
		border-radius: var(--radius-md);
		margin-inline: calc(-1 * var(--space-3));
	}
</style>

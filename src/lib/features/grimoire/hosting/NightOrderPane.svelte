<script lang="ts">
	import type { Night } from '#lib/core/model/overrides.ts';
	import type { ScriptNightRow } from '#lib/core/rules/night/script-night.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import PlayerNightOrder from '#lib/features/player/PlayerNightOrder.svelte';
	import {
		teamInfoEntry,
		type PlayerNight,
		type PlayerNightEntry
	} from '#lib/features/player/player-script.ts';
	import NightListButton from '#lib/features/grimoire/night/NightListButton.svelte';
	import { nightList } from '#lib/features/grimoire/night/night-list.svelte.ts';
	import { outOfNight } from '#lib/features/grimoire/night/night-steps.ts';
	import type { NightWalk } from '#lib/features/grimoire/night/night-walk.svelte.ts';

	/**
	 * Between nights, the pane's Night tab: both nights' steps for this game, as the Script's
	 * night order shows them, each night closing from its header (Trevor, 2026-11-16: "first
	 * night and other nights should be collapsible"). The next night first. The icon over them
	 * lists the whole script instead, as on tonight's checklist (NightListButton).
	 */
	interface Props {
		walk: NightWalk;
		/** Before Start game the first night is next; after it, the other nights. */
		setup: boolean;
	}

	let { walk, setup }: Props = $props();

	let box = $state<HTMLElement>();
	const rowsOf = (night: Night): ScriptNightRow[] =>
		nightList.current === 'tonight'
			? walk.upcoming(night).map((step) => ({ step, state: 'wakes' }))
			: walk.script(night);

	const nights = $derived.by((): PlayerNight[] => {
		const all = (['first', 'other'] as const).map((night) => ({
			night,
			entries: rowsOf(night).flatMap(({ step, state }): PlayerNightEntry[] => {
				const out = outOfNight(state);
				if (step.kind === 'marker')
					return step.team !== undefined
						? [{ ...teamInfoEntry(step), out }]
						: [{ kind: 'marker', id: step.id }];
				return step.character
					? [{ kind: 'character', character: step.character, text: step.reminder, out }]
					: [];
			})
		}));
		return setup ? all : all.reverse();
	});
</script>

<header><NightListButton {box} /></header>
<div class="night-pane" {@attach moreGlow} bind:this={box}>
	<PlayerNightOrder {nights} storageKey="board:night" names={nightList.current === 'script'} />
</div>

<style>
	/* Where tonight's head has its icons (StepHead). */
	header {
		display: flex;
		justify-content: flex-end;
		margin-inline: var(--pane-gutter, 0rem);
	}
	.night-pane {
		flex: 1;
		min-height: 0;
		/* The pane's inset inside the scroll box (StorytellerPane). */
		padding-inline: var(--pane-gutter, 0rem);
		padding-block-end: var(--space-3);
		overflow-y: auto;
		/* Room kept for the scrollbar, so nothing moves as it comes and goes (Trevor, 2026-11-17). */
		scrollbar-gutter: stable;
		overscroll-behavior: contain;
	}
	/* The nights as far apart as the Day tab's sections (DayPanel), each band its own edge
	   (Trevor, 2026-11-18: "spacing between first night and other night row is different"). */
	.night-pane :global(.section-stack) {
		gap: var(--space-5);
	}
</style>

<script lang="ts">
	import type { Night } from '#lib/core/model/overrides.ts';
	import type { ScriptNightRow } from '#lib/core/rules/night/script-night.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import PlayerNightOrder from '#lib/features/player/PlayerNightOrder.svelte';
	import {
		teamInfoEntry,
		type PlayerNight,
		type PlayerNightEntry
	} from '#lib/features/player/player-script.ts';
	import { nightOrderLabel, phaseTab } from '#lib/features/reference/game-words.svelte.ts';
	import NightListButton from '#lib/features/grimoire/night/NightListButton.svelte';
	import { nightList } from '#lib/features/grimoire/night/night-list.svelte.ts';
	import { outOfNight } from '#lib/features/grimoire/night/night-steps.ts';
	import type { NightWalk } from '#lib/features/grimoire/night/night-walk.svelte.ts';

	/**
	 * Between nights, the pane's Night tab: one night's steps for this game, as the Script's
	 * night order shows them. The switch over them picks the night, the next one until then, with
	 * the icon that lists the whole script beside it, as on tonight's checklist (NightListButton),
	 * so the icon has no row to itself (Trevor, 2026-12-31: "One night at a time").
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

	const NIGHTS = ['first', 'other'] as const satisfies readonly Night[];
	let shown = $derived<Night>(setup ? 'first' : 'other');
	const night = $derived<PlayerNight>({
		night: shown,
		entries: rowsOf(shown).flatMap(({ step, state }): PlayerNightEntry[] => {
			const out = outOfNight(state);
			if (step.kind === 'marker')
				return step.team !== undefined
					? [{ ...teamInfoEntry(step), out }]
					: [{ kind: 'marker', id: step.id }];
			return step.character
				? [{ kind: 'character', character: step.character, text: step.reminder, out }]
				: [];
		})
	});
	function show(night: Night) {
		shown = night;
		box?.scrollTo({ top: 0 });
	}
</script>

<header>
	<!-- eslint-disable-next-line grim/dropdown-choice -- Trevor picked this switch, 2026-12-31 (option C) -->
	<ChoiceGroup
		label={phaseTab('night')}
		hideLabel
		layout="joined"
		testid="night-shown"
		value={shown}
		options={NIGHTS.map((value) => ({ value, label: nightOrderLabel(value) }))}
		onChange={show}
	/>
	<NightListButton {box} />
</header>
<div class="night-pane" {@attach moreGlow} bind:this={box}>
	<PlayerNightOrder nights={[night]} bare />
</div>

<style>
	/* The icon is where tonight's head has it (StepHead). */
	header {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-2);
		margin: var(--space-1) var(--pane-gutter, 0rem) var(--space-2);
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
</style>

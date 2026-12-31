<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import GuidedStep from '#lib/features/grimoire/night/GuidedStep.svelte';
	import NightChecklist from '#lib/features/grimoire/night/NightChecklist.svelte';
	import type { NightWalk } from '#lib/features/grimoire/night/night-walk.svelte.ts';
	import type { PhaseFlow } from '#lib/features/grimoire/phase-flow.svelte.ts';
	import { sidePane } from '#lib/features/room/side-pane.svelte.ts';
	import NightOrderPane from './NightOrderPane.svelte';

	/**
	 * The pane's Night tab, beside the board: during a night, tonight's checklist or the step
	 * opened from it (Trevor, 2026-12-22, "A: Checklist first"); between nights, both nights'
	 * order.
	 */
	interface Props extends Pick<
		ComponentProps<typeof GuidedStep>,
		'grimoire' | 'onInfoTokens' | 'onChooseBluffs' | 'onShowGrimoire' | 'onDraw' | 'onDrag'
	> {
		walk: NightWalk;
		flow: PhaseFlow;
		ended: boolean;
		/** Before Start game. */
		setup: boolean;
	}

	let { grimoire, walk, flow, ended, setup, onDrag, ...step }: Props = $props();
	/** Asked over the board, which a phone's pane covers, so the night can be checked first. */
	function endNight(): void {
		if (!sidePane.beside) sidePane.hide();
		flow.endNightOpen = true;
	}
	/** A phone's pane gives way to the board, however it was opened: the bar's tab or the strip. */
	function toBoard(placing: boolean): boolean {
		if (placing && walk.placing && !sidePane.beside) sidePane.hide();
		return placing;
	}
</script>

{#if walk.walk && !ended && walk.listed}
	<NightChecklist
		{grimoire}
		{walk}
		night={walk.walk.night}
		onPlace={(on, reminder, at) => toBoard(walk.placeFromList(on, reminder, at))}
		onDone={() => flow.endHint++}
		onEndNight={endNight}
		{onDrag}
	/>
{:else if walk.walk && !ended}
	<GuidedStep
		{...step}
		{grimoire}
		step={walk.guidedStep}
		night={walk.guided?.night ?? walk.walk.night}
		steps={walk.guidedSteps}
		onStep={(next) => walk.open(next)}
		onNext={() => walk.next() || flow.endHint++}
		onEndNight={endNight}
		walkNotes={{ asleepBy: walk.asleepRule, emptySeatBy: walk.emptySeatRule, attack: walk.attack }}
		onList={() => (walk.listed = true)}
		onPlace={(reminder, at) => toBoard(walk.placeOnBoard(reminder, at))}
		{onDrag}
		onClose={() => sidePane.hide()}
	/>
{:else}
	<NightOrderPane {walk} {setup} />
{/if}

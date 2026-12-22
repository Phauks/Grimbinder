<script lang="ts">
	import type { Game } from '#lib/core/model/index.ts';
	import {
		opensWithDay,
		phaseAfter,
		phaseBefore,
		playsNights,
		type PlayedPhase
	} from '#lib/core/rules/game-phase.ts';
	import { phaseText } from '#lib/features/game/phase-text.ts';
	import type { PhaseFlow } from '#lib/features/grimoire/phase-flow.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Select from '#lib/ui/primitives/Select.svelte';

	/**
	 * Which night or day it is, at the top of the pane's Day and Night tabs, and the way to any
	 * other (Trevor, 2026-12-22, "A: Drop-down on Day and Night"): the next three, and every one
	 * played. Picking one asks first (PhaseDialogs). A game with no nights lists its days alone.
	 */
	interface Props {
		game: Game;
		flow: PhaseFlow;
		now: PlayedPhase;
	}

	let { game, flow, now }: Props = $props();

	const LATER = 3;
	const phases = $derived.by(() => {
		const dayFirst = opensWithDay(game);
		const plays = (p: PlayedPhase) => p.kind === 'day' || playsNights(game);
		const later: PlayedPhase[] = [];
		for (let p = phaseAfter(now, dayFirst); later.length < LATER; p = phaseAfter(p, dayFirst))
			if (plays(p)) later.unshift(p);
		const earlier: PlayedPhase[] = [];
		for (let p = phaseBefore(now, dayFirst); p; p = phaseBefore(p, dayFirst))
			if (plays(p)) earlier.push(p);
		return { later, earlier };
	});
	const key = (p: PlayedPhase) => `${p.kind}-${p.number}`;
	const under = (group: string) => (p: PlayedPhase) => ({
		value: key(p),
		label: phaseText(p),
		group
	});
	const options = $derived([
		...phases.later.map(under(t('day.phaseLater'))),
		under(t('day.phaseNow'))(now),
		...phases.earlier.map(under(t('day.phaseEarlier')))
	]);

	function pick(value: string): void {
		flow.goingEarlier = phases.earlier.some((p) => key(p) === value);
		flow.goingTo = [...phases.later, ...phases.earlier].find((p) => key(p) === value);
	}
</script>

<span class="phase"
	><Select
		label={t('day.phase')}
		hideLabel
		value={key(now)}
		{options}
		listFitsTrigger={false}
		testid="phase-select"
		onChange={pick}
	/></span
>

<style>
	/* The tab's heading, as the plain name of the night was. */
	.phase {
		min-inline-size: 7.5rem;
	}
	.phase :global([data-part='trigger']) {
		padding-inline: var(--space-2);
		color: var(--heading);
		font-weight: 700;
		font-size: 1.1rem;
	}
</style>

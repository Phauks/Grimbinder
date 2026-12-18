<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { MINUTE_CHOICES, setupProblem, type SpyfallSetup } from '#lib/core/word-games/spyfall.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import PlayersSection from './PlayersSection.svelte';
	import { problemText } from './problem-text.ts';
	import SetupProblem from './SetupProblem.svelte';
	import { spyfall } from './spyfall-game.svelte.ts';

	/**
	 * Spyfall's own part of New game: the players, and how long each round's clock runs. The
	 * places and roles are the app's own.
	 */
	const last = spyfall.lastSetup();
	let players = $state<string[]>([...last.players]);
	let minutes = $state(last.minutes);

	const setup = $derived<SpyfallSetup>({ players, minutes });
	const problem = $derived(setupProblem(setup));

	function start() {
		spyfall.start(setup);
		void goto(resolve('/spyfall'));
	}
</script>

<PlayersSection bind:players />
<PageSection title={t('word-games.roundClock')}>
	<NumberSelect
		label={t('word-games.roundClock')}
		hideLabel
		value={minutes}
		max={MINUTE_CHOICES.at(-1) ?? 10}
		values={MINUTE_CHOICES}
		format={(m) => t('word-games.minutes', { count: m })}
		onchange={(v) => (minutes = v)}
	/>
</PageSection>
<SetupProblem
	problem={problemText(problem, t('word-games.spyfall'), { most: 12 })}
	onstart={start}
/>

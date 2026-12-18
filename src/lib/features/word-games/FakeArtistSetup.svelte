<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		LAP_CHOICES,
		MASTER,
		setupProblem,
		type FakeArtistSetup
	} from '#lib/core/word-games/fake-artist.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import { fakeArtist } from './fake-artist-game.svelte.ts';
	import PlayersSection from './PlayersSection.svelte';
	import { problemText } from './problem-text.ts';
	import SetupProblem from './SetupProblem.svelte';
	import WordsSection from './WordsSection.svelte';

	/**
	 * A Fake Artist Goes to New York's own part of New game: the players, where the word comes
	 * from (one of the app's lists, the host's own words, or a Question Master each round), and
	 * how many laps of drawing come before the pointing.
	 */
	const last = fakeArtist.lastSetup();
	let players = $state<string[]>([...last.players]);
	let list = $state(last.list);
	let ownWords = $state<string[]>([...(last.ownWords ?? [])]);
	let laps = $state(last.laps);

	const setup = $derived<FakeArtistSetup>({ players, laps, list, ownWords });
	const problem = $derived(setupProblem(setup));

	function start() {
		fakeArtist.start(setup);
		void goto(resolve('/fake-artist'));
	}
</script>

<PlayersSection bind:players />
<WordsSection
	bind:list
	bind:ownWords
	more={[{ value: MASTER, label: t('word-games.masterWrites') }]}
/>
<PageSection title={t('word-games.laps')}>
	<NumberSelect
		label={t('word-games.laps')}
		hideLabel
		value={laps}
		max={LAP_CHOICES.at(-1) ?? 3}
		values={LAP_CHOICES}
		onchange={(v) => (laps = v)}
	/>
</PageSection>
<SetupProblem
	problem={problemText(problem, t('word-games.fake-artist'), {
		least: list === MASTER ? 4 : 3
	})}
	onstart={start}
/>

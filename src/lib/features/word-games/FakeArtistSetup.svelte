<script lang="ts">
	import {
		LAP_CHOICES,
		MASTER,
		setupProblem,
		type FakeArtistSetup
	} from '#lib/core/word-games/fake-artist.ts';
	import type { FakeArtistTableSetup } from '#lib/core/word-games/fake-artist-party.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { Snippet } from 'svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import { fakeArtist } from './fake-artist-game.svelte.ts';
	import { problemText } from './problem-text.ts';
	import WordGameSetup from './WordGameSetup.svelte';
	import WordsSection from './WordsSection.svelte';

	/**
	 * A Fake Artist Goes to New York's own setup screen: the players, where the word comes
	 * from (one of the app's lists, the host's own words, or a Question Master each round), and
	 * how many laps of drawing come before the pointing. In a room (`room`), the players are who
	 * joined it, and the room deals.
	 */
	interface Props {
		room?: {
			players: readonly string[];
			seats: Snippet;
			/** Why it can't start beyond its setup, such as a room that didn't open. */
			problem?: string;
			onstart: (setup: FakeArtistTableSetup) => void;
		};
	}

	let { room }: Props = $props();
	const last = fakeArtist.lastSetup();
	let players = $state<string[]>([...last.players]);
	let list = $state(last.list);
	let ownWords = $state<string[]>([...(last.ownWords ?? [])]);
	let laps = $state(last.laps);

	const setup = $derived<FakeArtistSetup>({
		players: room?.players ?? players,
		laps,
		list,
		ownWords
	});
	const problem = $derived(setupProblem(setup));

	function start() {
		if (room) room.onstart({ laps, list, ownWords: $state.snapshot(ownWords) });
		else fakeArtist.start(setup);
	}
</script>

<WordGameSetup
	bind:players
	game="fake-artist"
	seats={room?.seats}
	problem={room?.problem ??
		problemText(problem, t('word-games.fake-artist'), { least: list === MASTER ? 4 : 3 })}
	onstart={start}
>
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
</WordGameSetup>

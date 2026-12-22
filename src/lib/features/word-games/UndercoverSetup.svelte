<script lang="ts">
	import {
		setupProblem,
		UNDERCOVER_CHOICES,
		type UndercoverSetup
	} from '#lib/core/word-games/undercover.ts';
	import type { UndercoverTableSetup } from '#lib/core/word-games/undercover-party.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { problemText } from './problem-text.ts';
	import type { RoomSetup } from './room-setup.ts';
	import WordGameSetup from './WordGameSetup.svelte';
	import WordsSection from './WordsSection.svelte';
	import { undercover } from './undercover-game.svelte.ts';

	/**
	 * Undercover's own setup screen: the players and words every word game has (the near
	 * word is drawn from the same list), how many Undercovers, and whether Mr. White plays.
	 * In a room (`room`), the players are who joined it, and the room deals.
	 */
	interface Props {
		room?: RoomSetup<UndercoverTableSetup>;
	}

	let { room }: Props = $props();
	const last = undercover.lastSetup();
	let players = $state<string[]>([...last.players]);
	let list = $state(last.list);
	let ownWords = $state<string[]>([...(last.ownWords ?? [])]);
	let undercovers = $state(last.undercovers);
	let mrWhite = $state(last.mrWhite);

	const setup = $derived<UndercoverSetup>({
		players: room?.players ?? players,
		list,
		ownWords,
		undercovers,
		mrWhite
	});
	const problem = $derived(setupProblem(setup));

	function start() {
		if (room) room.onstart({ list, ownWords: $state.snapshot(ownWords), undercovers, mrWhite });
		else undercover.start(setup);
	}
</script>

<WordGameSetup
	bind:players
	game="undercover"
	seats={room?.seats}
	problem={room?.problem ?? problemText(problem, t('word-games.undercover'))}
	onstart={start}
>
	<WordsSection bind:list bind:ownWords />
	<PageSection title={t('word-games.roles')}>
		<NumberSelect
			label={t('word-games.undercovers')}
			value={undercovers}
			max={UNDERCOVER_CHOICES.at(-1) ?? 3}
			values={UNDERCOVER_CHOICES}
			onchange={(v) => (undercovers = v)}
		/>
		<Toggle
			label={t('word-games.mrWhite')}
			description={t('word-games.mrWhiteLine')}
			checked={mrWhite}
			onChange={(v) => (mrWhite = v)}
		/>
	</PageSection>
</WordGameSetup>

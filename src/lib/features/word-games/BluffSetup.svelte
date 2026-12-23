<script lang="ts">
	import { ALL_KINDS, QUESTION_KINDS } from '#lib/core/word-games/questions.ts';
	import type { BluffTableSetup } from '#lib/core/word-games/bluff-party.ts';
	import { usualTurns, type BluffRules } from '#lib/core/word-games/bluff-rules.ts';
	import { bluffProblem, type BluffSetup } from '#lib/core/word-games/bluff.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { untrack } from 'svelte';
	import type { BluffStore } from './bluff-games.svelte.ts';
	import { problemText } from './problem-text.ts';
	import type { RoomSetup } from './room-setup.ts';
	import WordGameSetup from './WordGameSetup.svelte';

	/**
	 * The setup screen of a game of made-up answers: the players, which kind of question, and how
	 * often each player guesses (the file's number for the table until another is chosen). In a
	 * room (`room`), the players are who joined it, and the room starts it.
	 */
	interface Props {
		rules: BluffRules;
		store: BluffStore;
		room?: RoomSetup<BluffTableSetup>;
	}

	let { rules, store, room }: Props = $props();
	const last = untrack(() => store.lastSetup());
	let players = $state<string[]>([...last.players]);
	let kind = $state(last.kind);
	let chosenTurns = $state<number>();

	const seated = $derived(room?.players ?? players);
	const turns = $derived(chosenTurns ?? usualTurns(rules, seated.length));
	const setup = $derived<BluffSetup>({ players: seated, turns, kind });
	const problem = $derived(
		problemText(bluffProblem(rules, setup), rules.name, {
			least: rules.setup.min,
			most: rules.setup.max
		})
	);
	const turnChoices = $derived(Array.from({ length: rules.turns.most }, (_, i) => i + 1));
	const turnsTitle = $derived(t('word-games.guesserTurns', { role: rules.answers.guesser.one }));

	function start() {
		if (room) room.onstart({ turns, kind });
		else store.start($state.snapshot(setup));
	}
</script>

<WordGameSetup
	bind:players
	game={rules.id}
	seats={room?.seats}
	problem={room?.problem ?? problem}
	onstart={start}
>
	<PageSection title={t('word-games.questions')}>
		<Select
			label={t('word-games.questions')}
			hideLabel
			value={kind}
			options={[
				{ value: ALL_KINDS, label: t('word-games.allKinds') },
				...QUESTION_KINDS.map((k) => ({ value: k.id, label: k.name }))
			]}
			onChange={(v) => (kind = v)}
			testid="{rules.id}-kind"
		/>
	</PageSection>
	<PageSection title={turnsTitle}>
		<NumberSelect
			label={turnsTitle}
			hideLabel
			value={turns}
			max={rules.turns.most}
			values={turnChoices}
			onchange={(v) => (chosenTurns = v)}
		/>
	</PageSection>
</WordGameSetup>

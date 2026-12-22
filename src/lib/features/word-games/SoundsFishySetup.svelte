<script lang="ts">
	import { ALL_KINDS, QUESTION_KINDS } from '#lib/core/word-games/questions.ts';
	import {
		setupProblem,
		SOUNDS_FISHY_MAX_PLAYERS,
		SOUNDS_FISHY_MIN_PLAYERS,
		TURN_CHOICES,
		usualTurns,
		type SoundsFishySetup
	} from '#lib/core/word-games/sounds-fishy.ts';
	import type { SoundsFishyTableSetup } from '#lib/core/word-games/sounds-fishy-party.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { problemText } from './problem-text.ts';
	import { soundsFishy } from './sounds-fishy-game.svelte.ts';
	import type { RoomSetup } from './room-setup.ts';
	import WordGameSetup from './WordGameSetup.svelte';

	/**
	 * Sounds Fishy's own setup screen: the players, which kind of question, and how often each
	 * player is the Guesser (the rulebook's number for the table until another is chosen). In a
	 * room (`room`), the players are who joined it, and the room starts it.
	 */
	interface Props {
		room?: RoomSetup<SoundsFishyTableSetup>;
	}

	let { room }: Props = $props();
	const last = soundsFishy.lastSetup();
	let players = $state<string[]>([...last.players]);
	let kind = $state(
		QUESTION_KINDS.some((k) => k.id === last.kind) ? last.kind : (ALL_KINDS as string)
	);
	let chosenTurns = $state<number>();

	const seated = $derived(room?.players ?? players);
	const turns = $derived(chosenTurns ?? usualTurns(seated.length));
	const setup = $derived<SoundsFishySetup>({ players: seated, turns, kind });
	const problem = $derived(setupProblem(setup));

	function start() {
		if (room) room.onstart({ turns, kind });
		else soundsFishy.start(setup);
	}
</script>

<WordGameSetup
	bind:players
	game="sounds-fishy"
	seats={room?.seats}
	problem={room?.problem ??
		problemText(problem, t('word-games.sounds-fishy'), {
			least: SOUNDS_FISHY_MIN_PLAYERS,
			most: SOUNDS_FISHY_MAX_PLAYERS
		})}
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
			testid="sounds-fishy-kind"
		/>
	</PageSection>
	<PageSection title={t('word-games.guesserTurns')}>
		<NumberSelect
			label={t('word-games.guesserTurns')}
			hideLabel
			value={turns}
			max={TURN_CHOICES.at(-1) ?? 3}
			values={TURN_CHOICES}
			onchange={(v) => (chosenTurns = v)}
		/>
	</PageSection>
</WordGameSetup>

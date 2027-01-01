<script lang="ts">
	import type { OpenGame } from '#lib/features/game/session.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import { ANSWER_KINDS, canAsk, picksFor, type AnswerKind } from './answer-kinds.ts';
	import type { AskDraft } from './ask-draft.svelte.ts';
	import OwnAnswers from './OwnAnswers.svelte';

	/** What a question may be answered with, as tiles; a list of your own is written in a dialog. */
	let { draft, game }: { draft: AskDraft; game: OpenGame } = $props();

	let writing = $state(false);
	const options = $derived(
		ANSWER_KINDS.map(({ kind, name, icon }) => ({
			value: kind,
			label: t(name),
			// Once written, its tile opens the list again.
			icon: kind === 'list' && draft.kind === 'list' ? ('edit' as const) : icon,
			disabled:
				(kind === 'player' || kind === 'character') &&
				!canAsk(picksFor(kind, game, { own: [], withBoard: false }))
		}))
	);

	/** '' is a press on the chosen tile. */
	function choose(kind: AnswerKind | ''): void {
		if (kind === 'list' || (kind === '' && draft.kind === 'list')) writing = true;
		else if (kind) draft.kind = kind;
	}
</script>

<ChoiceGroup
	label={t('rulings.kind')}
	layout="tiles"
	value={draft.kind}
	{options}
	clearable
	onChange={choose}
	testid="ruling-kind"
/>

<OwnAnswers
	bind:open={writing}
	answers={draft.own}
	onConfirm={(answers) => {
		draft.own = answers;
		draft.kind = 'list';
	}}
/>

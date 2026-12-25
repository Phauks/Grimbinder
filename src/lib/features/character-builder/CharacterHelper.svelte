<script lang="ts">
	import { builderRuleset } from '#lib/core/data/game-characters.ts';
	import { summaryOf } from '#lib/core/data/field-spec.ts';
	import { characterToSend, characterWithDraft, gameForAsk } from '#lib/core/helper/use-draft.ts';
	import { ruleRows } from '#lib/core/rules/character-builder-rules.ts';
	import { fieldsFromEntry, previewCharacter } from '#lib/core/rules/character-builder.ts';
	import AbilityText from '#lib/features/characters/AbilityText.svelte';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import HelperPanel from '#lib/features/helper/HelperPanel.svelte';
	import { characterTalk } from '#lib/features/helper/helper-talk.svelte.ts';
	import { isEmptyCharacterDraft, withGameType } from './draft.ts';
	import type { CharacterBuilderDraft } from './stores.svelte.ts';

	/** The Helper on the Character builder, writing characters for the game chosen there. */
	interface Props {
		draft: CharacterBuilderDraft;
		/** After a draft goes in the form (closes the sheet it is in). */
		onUsed?: () => void;
	}
	let { draft, onUsed }: Props = $props();

	const now = $derived(draft.current);
	const game = $derived(builderRuleset(now.game));

	function use(entry: Record<string, unknown>) {
		draft.setFields(withGameType(characterWithDraft(now.fields, entry, game), now.game));
		onUsed?.();
		return $state.snapshot(draft.current);
	}
</script>

<HelperPanel
	talk={characterTalk}
	form={$state.snapshot(now)}
	sending={isEmptyCharacterDraft(now) ? undefined : characterToSend(now.fields, game)}
	game={gameForAsk(game)}
	lines={(entry) => ({
		runs: ruleRows(fieldsFromEntry(entry), game).map(({ rule, value }) => ({
			text: rule.label,
			how: summaryOf(value, rule.field)
		})),
		byHand: []
	})}
	onUse={use}
	onUndo={(before) => draft.replace(before)}
>
	{#snippet row(entry)}
		{@const character = previewCharacter(fieldsFromEntry(entry))}
		<CharacterPiece template="row" {character} interactive={false}
			>{#snippet abilityText()}<AbilityText text={character.ability} />{/snippet}</CharacterPiece
		>
	{/snippet}
</HelperPanel>

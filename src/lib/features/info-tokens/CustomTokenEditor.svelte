<!--
	The custom info card editor (InfoTokenList): the card's words with a live preview, what it
	asks for, each set on its own (Trevor, 2026-10-18), and the characters it belongs to.
-->
<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { Character, CharacterId } from '#lib/core/data/index.ts';
	import { INFO_TOKEN_GROUPS, MAX_ASKED_CHARACTERS } from '#lib/core/data/info-tokens.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import SharedPicker from '#lib/features/characters/CharacterPicker.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import FontSelect from '#lib/ui/fonts/FontSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import TextListField from '#lib/ui/primitives/TextListField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { plainText } from '#lib/core/text/rich.ts';
	import {
		editorAsks,
		editorDetail as detailOf,
		editorFor,
		wholeNumber,
		type CharacterCount,
		type EditorFields
	} from './custom-token-editor.ts';
	import {
		MAX_CARD_TEXT,
		MAX_CHOICE_TEXT,
		MAX_CHOICES,
		parseAsks,
		type MadeCard,
		type SetCard
	} from '#lib/core/data/info-token-cards.ts';
	import { customInfoTokens } from './custom-tokens.svelte.ts';
	import CardEditorLayout from './CardEditorLayout.svelte';
	import RichTextField from '#lib/ui/primitives/RichTextField.svelte';

	interface Props {
		/** Characters a card can belong to (the script's, or every one off a game). */
		characters: readonly Character[];
		/** The game a new card is worded for. */
		game: string;
		/**
		 * Given, Confirm hands the card here instead of keeping it on this device (a game of one's
		 * own keeps its cards in its file). A new card has no id yet.
		 */
		onsave?: (card: Omit<SetCard, 'id'> & { id?: string }) => void;
	}

	let { characters, game, onsave }: Props = $props();

	let open = $state(false);
	/** The edit dialog shows the card's text, or the characters it belongs to. */
	let editView = $state<'text' | 'characters'>('text');
	let editing = $state<EditorFields>(editorFor());
	const byId = $derived(new Map(characters.map((c) => [c.id, c])));
	const editOwners = $derived(
		editing.characterIds.flatMap((id) => {
			const character = byId.get(id);
			return character ? [character] : [];
		})
	);
	/** The editor's preview shows where the filled-in part goes. */
	const editorDetail = $derived(detailOf(editing));

	/** Opens a card to edit, or a new one. */
	export function edit(token?: MadeCard) {
		editing = editorFor(token);
		editView = 'text';
		open = true;
	}

	function toggleOwner(id: CharacterId) {
		editing.characterIds = editing.characterIds.includes(id)
			? editing.characterIds.filter((other) => other !== id)
			: [...editing.characterIds, id];
	}

	function save() {
		if (!plainText(editing.text).trim()) return;
		if (onsave) {
			const asks = parseAsks(editorAsks(editing));
			onsave({
				...(editing.id === undefined ? {} : { id: editing.id }),
				text: editing.text.trim(),
				source: 'custom',
				group: editing.group,
				...(editing.font ? { font: editing.font } : {}),
				...(asks ? { asks } : {}),
				...(asks?.value && editing.answerOnly ? { answerOnly: true as const } : {}),
				...(editing.characterIds.length ? { characterIds: [...editing.characterIds] } : {})
			});
			open = false;
			return;
		}
		customInfoTokens.save(editing.text, game, editing.id, {
			characterIds: editing.characterIds,
			asks: editorAsks(editing),
			answerOnly: editing.answerOnly,
			group: editing.group,
			font: editing.font
		});
		open = false;
	}

	/** A range needs room for two numbers; switching keeps what was set where it can. */
	function setCount(count: CharacterCount) {
		editing.count = count;
		if (count === 'range') {
			editing.characters = Math.max(editing.characters, 2);
			editing.fewest = Math.min(editing.fewest, editing.characters - 1);
		}
	}
</script>

<Dialog
	bind:open
	size="full"
	title={editView === 'characters'
		? t('info-tokens.belongsTo')
		: t(editing.id ? 'info-tokens.edit' : 'info-tokens.newLabel')}
>
	{#if editView === 'characters'}
		<SharedPicker
			{characters}
			mode="multi"
			selected={editing.characterIds}
			onSelect={toggleOwner}
		/>
	{:else}
		<CardEditorLayout
			title={editing.answerOnly && editorDetail
				? undefined
				: plainText(editing.text).trim()
					? editing.text
					: t('info-tokens.text')}
			detail={editorDetail}
			font={editing.font}
		>
			<RichTextField
				bind:value={editing.text}
				label={t('info-tokens.text')}
				maxlength={MAX_CARD_TEXT}
				multiline
				lists
				display
			/>
			<!-- The font of its words (Trevor, 2026-12-22). -->
			<FontSelect
				label={t('info-tokens.font')}
				role="heading"
				value={editing.font}
				none={t('info-tokens.gameFont')}
				onChange={(font) => (editing.font = font)}
			/>
			<!-- Its section (Trevor, 2026-12-16) once shared in an info token set. -->
			<Select
				label={t('info-tokens.section')}
				value={editing.group}
				options={INFO_TOKEN_GROUPS.map((value) => ({
					value,
					label: t(`info-tokens.group.${value}`)
				}))}
				onChange={(value) => (editing.group = value)}
			/>
			<!-- Each thing it asks for, set on its own (Trevor, 2026-10-18). -->
			<Select
				label={t('info-tokens.input')}
				value={editing.input}
				options={(['none', 'text', 'number', 'choices'] as const).map((value) => ({
					value,
					label: t(`info-tokens.inputs.${value}`)
				}))}
				onChange={(value) => (editing.input = value)}
			/>
			{#if editing.input === 'number'}
				<div class="range">
					<TextField
						label={t('info-tokens.min')}
						inputmode="numeric"
						filter={wholeNumber}
						bind:value={editing.min}
					/>
					<TextField
						label={t('info-tokens.max')}
						inputmode="numeric"
						filter={wholeNumber}
						bind:value={editing.max}
					/>
				</div>
			{:else if editing.input === 'choices'}
				<TextListField
					label={t('info-tokens.choices')}
					values={editing.choices}
					onChange={(values) => (editing.choices = values.slice(0, MAX_CHOICES))}
					rowLabel={(number) => t('info-tokens.choiceNumber', { number })}
					removeLabel={(number) => t('info-tokens.choiceRemove', { number })}
					addLabel={t('info-tokens.choiceAdd')}
					maxlength={MAX_CHOICE_TEXT}
				/>
			{/if}
			<!-- Shown only while there is something to fill in, but always in place (no reflow). -->
			<Toggle
				label={t('info-tokens.answerOnly')}
				checked={editing.answerOnly && editing.input !== 'none'}
				disabled={editing.input === 'none'}
				onChange={(checked) => (editing.answerOnly = checked)}
			/>
			<!-- None, exact or a range, then its numbers, always in place (no reflow). -->
			<Select
				label={t('info-tokens.askCharacters')}
				value={editing.count}
				options={(['none', 'exact', 'range'] as const).map((value) => ({
					value,
					label: t(`info-tokens.characterCount.${value}`)
				}))}
				onChange={setCount}
			/>
			<div class="count-field">
				{#if editing.count === 'range'}
					<span class="count-label" aria-hidden="true">{t('info-tokens.from')}</span>
					<NumberSelect
						bind:value={editing.fewest}
						label={t('info-tokens.from')}
						hideLabel
						min={1}
						max={editing.characters - 1}
					/>
					<span class="count-label" aria-hidden="true">{t('info-tokens.to')}</span>
					<NumberSelect
						bind:value={editing.characters}
						label={t('info-tokens.to')}
						hideLabel
						min={editing.fewest + 1}
						max={MAX_ASKED_CHARACTERS}
					/>
				{:else}
					<span class="count-label" aria-hidden="true">{t('info-tokens.howMany')}</span>
					<NumberSelect
						bind:value={editing.characters}
						label={t('info-tokens.howMany')}
						hideLabel
						min={1}
						max={MAX_ASKED_CHARACTERS}
						disabled={editing.count === 'none'}
					/>
				{/if}
			</div>
			<!-- As "These characters are not in play": chosen from those not in play. -->
			<Toggle
				label={t('info-tokens.notInPlay')}
				checked={editing.notInPlay && editing.count !== 'none'}
				disabled={editing.count === 'none'}
				onChange={(checked) => (editing.notInPlay = checked)}
			/>
			{#if characters.length > 0}
				<div class="belongs">
					<span class="belongs-label">{t('info-tokens.belongsTo')}</span>
					<span class="belongs-owners">
						{#each editOwners as owner (owner.id)}<CharacterPiece
								template="badge"
								characterId={owner.id}
								character={owner}
								interactive={false}
							/>{:else}<NoneState inline />{/each}
					</span>
					<Button icon="edit" onclick={() => (editView = 'characters')}
						>{t('info-tokens.chooseCharacters')}</Button
					>
				</div>
			{/if}
		</CardEditorLayout>
	{/if}
	{#snippet actions()}
		{#if editView === 'characters'}
			<Button variant="accent" onclick={() => (editView = 'text')}>{t('info-tokens.done')}</Button>
		{:else}
			<ModalActions
				onCancel={() => (open = false)}
				onConfirm={save}
				disabled={!plainText(editing.text).trim()}
			/>
		{/if}
	{/snippet}
</Dialog>

<style>
	.range {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: var(--space-2);
	}
	.count-field {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
	}
	.count-label {
		font-weight: 600;
	}
	.belongs {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
	.belongs-label {
		font-weight: 600;
	}
	.belongs-owners {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
		flex: 1;
	}
</style>

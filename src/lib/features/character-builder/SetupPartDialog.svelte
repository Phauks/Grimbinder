<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { untrack } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { Character, CharacterId } from '#lib/core/data/index.ts';
	import { SEATED_TYPES, type SeatedType } from '#lib/core/data/types.ts';
	import {
		setupPartText,
		type SetupPart,
		type SetupPartKind
	} from '#lib/core/rules/abilities/ability-parts.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import CharacterPicker from '#lib/features/characters/CharacterPicker.svelte';
	import { typeLabel } from '#lib/features/reference/game-words.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';

	/**
	 * Builds one clause of a setup bracket from its standard parts (Trevor, 2026-10-18: "see
	 * what standard things we can create to change setup ... Allow linking to other
	 * characters (think king and choirboy)"), or changes one the ability has. Only the
	 * controls the chosen change uses are shown (Trevor, 2026-12-16: the dialog "has fields you
	 * cannot change"); they all sit below the Change drop-down and its result line, so picking
	 * another change moves nothing above them.
	 *
	 * No "own text" change: a clause the app can't read stops the character being saved, and
	 * every clause it can read is one of these.
	 */
	interface Props {
		open: boolean;
		/** This character's name, for "+0 to +2 [name]s". */
		self: string;
		/** The characters a "+the [character]" link can name. */
		characters: readonly Character[];
		/** The clause being changed; absent: a new one. */
		editing?: SetupPart;
		onSave: (part: SetupPart) => void;
	}

	let { open = $bindable(), self, characters, editing, onSave }: Props = $props();

	type Kind = Exclude<SetupPartKind, 'text'>;

	let kind = $state<Kind>('count');
	let type = $state<SeatedType>('outsider');
	let from = $state(1);
	let second = $state<'none' | 'or' | 'to'>('none');
	let to = $state(1);
	let linked = $state<CharacterId>();
	let pickerOpen = $state(false);

	/** Starts from the clause being changed, else from "+1 Outsider". */
	function load(start: SetupPart | undefined) {
		kind = start && start.kind !== 'text' ? start.kind : 'count';
		type = start && 'type' in start ? start.type : 'outsider';
		from = start && 'from' in start ? start.from : 1;
		second = start?.kind === 'count' && start.to !== undefined ? (start.join ?? 'or') : 'none';
		to = start && 'to' in start && start.to !== undefined ? start.to : 1;
		linked = start?.kind === 'character' ? start.id : undefined;
	}

	$effect(() => {
		if (!open) return;
		const start = editing;
		untrack(() => load(start));
	});

	const linkedCharacter = $derived(characters.find((c) => c.id === linked));

	const part = $derived.by((): SetupPart | undefined => {
		switch (kind) {
			case 'count':
				return second === 'none' ? { kind, type, from } : { kind, type, from, to, join: second };
			case 'any':
			case 'none':
				return { kind, type };
			case 'copies':
				return { kind, from, to: Math.max(from, to) };
			case 'character':
				return linkedCharacter
					? { kind, id: linkedCharacter.id, name: linkedCharacter.name }
					: undefined;
		}
		return undefined;
	});

	const KINDS: readonly Kind[] = ['count', 'any', 'none', 'copies', 'character'];
	const kindOptions = KINDS.map((value) => ({
		value,
		label: t(`character-builder.setupKind.${value}`)
	}));
	const typeOptions = SEATED_TYPES.map((value) => ({ value, label: typeLabel(value) }));
	const secondOptions = (['none', 'or', 'to'] as const).map((value) => ({
		value,
		label: t(`character-builder.second.${value}`)
	}));

	function pickKind(next: Kind) {
		kind = next;
		// "More of this character" counts copies, never fewer than none.
		if (next === 'copies') {
			from = Math.max(0, from);
			to = Math.max(from, to);
		}
		if (next === 'character' && !linked) pickerOpen = true;
	}

	function save() {
		if (!part) return;
		onSave(part);
		open = false;
	}
</script>

<Dialog
	bind:open
	title={editing
		? t('character-builder.editSetupPartTitle')
		: t('character-builder.setupPartTitle')}
	size="full"
>
	<div class="part">
		<Select
			label={t('character-builder.setupKind')}
			value={kind}
			options={kindOptions}
			onChange={pickKind}
		/>
		<p class="result" data-testid="setup-part-preview">
			[{part ? setupPartText(part, self) : '…'}]
		</p>
		{#if kind === 'count' || kind === 'any' || kind === 'none'}
			<Select
				label={t('character-builder.type')}
				value={type}
				options={typeOptions}
				onChange={(v: SeatedType) => (type = v)}
			/>
		{/if}
		{#if kind === 'count'}
			<div class="numbers">
				<NumberSelect
					bind:value={from}
					min={-9}
					max={9}
					label={t('character-builder.number')}
					testid="setup-from"
				/>
				<Select
					label={t('character-builder.second')}
					value={second}
					options={secondOptions}
					onChange={(v: 'none' | 'or' | 'to') => (second = v)}
				/>
				<!-- Kept in place while "None", so choosing a second number moves nothing. -->
				<NumberSelect
					bind:value={to}
					min={-9}
					max={9}
					label={t('character-builder.secondNumber')}
					hideLabel
					disabled={second === 'none'}
					testid="setup-to"
				/>
			</div>
		{:else if kind === 'copies'}
			<div class="numbers">
				<NumberSelect
					bind:value={from}
					min={0}
					max={9}
					label={t('character-builder.number')}
					testid="setup-from"
				/>
				<NumberSelect
					value={Math.max(from, to)}
					min={from}
					max={9}
					label={t('character-builder.upTo')}
					onchange={(n) => (to = n)}
					testid="setup-to"
				/>
			</div>
		{:else if kind === 'character'}
			<div class="linked">
				<Button onclick={() => (pickerOpen = true)}>{t('character-builder.chooseLinked')}</Button>
				{#if linkedCharacter}
					<CharacterPiece
						template="badge"
						characterId={linkedCharacter.id}
						character={linkedCharacter}
					/>
				{:else}
					<NoneState inline />
				{/if}
			</div>
		{/if}
	</div>
	{#snippet actions()}
		<ModalActions onCancel={() => (open = false)} onConfirm={save} disabled={!part} />
	{/snippet}
</Dialog>

<Dialog bind:open={pickerOpen} title={t('character-builder.chooseLinked')} size="full">
	<CharacterPicker
		{characters}
		selected={linked ? [linked] : []}
		onSelect={(id) => {
			linked = id;
			pickerOpen = false;
		}}
	/>
</Dialog>

<style>
	.part {
		display: grid;
		gap: var(--space-3);
	}
	.numbers {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--space-3);
	}
	.linked {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap-target);
	}
	.result {
		margin: 0;
		font-style: italic;
	}
</style>

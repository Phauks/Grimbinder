<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { type Character } from '#lib/core/data/index.ts';
	import {
		OPENINGS,
		RESULT_PHRASES,
		readChoice,
		readAbility,
		readAction,
		resultPhrase,
		setupPartText,
		withChoice,
		withOpening,
		withResult,
		withSetup,
		type SetupPart
	} from '#lib/core/rules/abilities/ability-parts.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import ChoiceFields from './ChoiceFields.svelte';
	import SetupPartDialog from './SetupPartDialog.svelte';

	/**
	 * The ability, from standard parts (Trevor, 2026-10-18): when it acts, who it chooses and
	 * how many, and what then happens, the rest in the user's words, and the [setup] bracket built clause by
	 * clause. The text field always holds the whole ability and can be typed freely; the part
	 * controls read it and rewrite only their own part.
	 */
	interface Props {
		ability: string;
		/** The character's name, for "+0 to +2 [name]s". */
		name: string;
		/** Characters a setup change can link to ("+the Cattle Baron"). */
		characters: readonly Character[];
		onchange: (ability: string) => void;
	}

	let { ability, name, characters, onchange }: Props = $props();

	/** The Select's value for an ability that opens with none of the phrases. */
	const NONE = 'none';

	let partOpen = $state(false);
	/** The place of the clause being changed; absent: adding one. */
	let editing = $state<number>();

	const findByName = (text: string) => {
		const c = characters.find((x) => x.name.toLowerCase() === text.trim().toLowerCase());
		return c && { id: c.id, name: c.name };
	};
	const parts = $derived(readAbility(ability, name, findByName));
	const action = $derived(readAction(parts.rest, !!parts.opening));

	const phraseOptions = (phrases: readonly string[]) => [
		{ value: NONE, label: t('character-builder.openingNone') },
		...phrases.map((phrase) => ({ value: phrase, label: phrase }))
	];
	/** Those offered, and the one this ability already has. */
	const openingOptions = $derived(
		phraseOptions([
			...OPENINGS,
			...(!parts.opening || OPENINGS.includes(parts.opening) ? [] : [parts.opening])
		])
	);
	const resultOptions = phraseOptions(RESULT_PHRASES);
	const picked = (value: string) => (value === NONE ? '' : value);

	function setSetup(setup: SetupPart[]) {
		onchange(withSetup(ability, setup, name));
	}

	function addPart() {
		editing = undefined;
		partOpen = true;
	}

	function changePart(i: number) {
		editing = i;
		partOpen = true;
	}

	function savePart(part: SetupPart) {
		const i = editing;
		setSetup(
			i === undefined ? [...parts.setup, part] : parts.setup.map((p, j) => (j === i ? part : p))
		);
	}
</script>

<div class="ability-field">
	<Select
		label={t('character-builder.opening')}
		value={parts.opening || NONE}
		options={openingOptions}
		onChange={(opening: string) => onchange(withOpening(ability, picked(opening), name))}
	/>
	<ChoiceFields
		choice={readChoice(action.choice)}
		onchange={(choice) => onchange(withChoice(ability, choice, name))}
	/>
	<Select
		label={t('character-builder.result')}
		value={resultPhrase(action.result) || NONE}
		options={resultOptions}
		onChange={(result: string) => onchange(withResult(ability, picked(result), name))}
	/>
	<TextField
		label={t('character-builder.ability')}
		multiline
		value={ability}
		testid="character-ability"
		oninput={onchange}
	/>
	<section class="setup" aria-label={t('character-builder.setupChanges')}>
		<div class="setup-head">
			<h3>{t('character-builder.setupChanges')}</h3>
			<Button onclick={addPart}>{t('character-builder.addSetupChange')}</Button>
		</div>
		<ul data-testid="setup-parts">
			{#each parts.setup as part, i (i)}
				{@const text = setupPartText(part, name)}
				<li>
					<span>{text}</span>
					<Menu
						label={t('character-builder.setupChangeMenu', { text })}
						items={[
							{
								value: 'edit',
								label: t('character-builder.changeRule'),
								onSelect: () => changePart(i)
							},
							{
								value: 'remove',
								label: t('character-builder.removeRule'),
								onSelect: () => setSetup(parts.setup.filter((_, j) => j !== i))
							}
						]}
					/>
				</li>
			{:else}
				<NoneState as="li" icon="bag" text={t('none.setupChanges')} />
			{/each}
		</ul>
	</section>
</div>

<SetupPartDialog
	bind:open={partOpen}
	self={name}
	{characters}
	editing={editing === undefined ? undefined : parts.setup[editing]}
	onSave={savePart}
/>

<style>
	.ability-field {
		display: grid;
		gap: var(--space-3);
	}
	.setup-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: var(--space-2);
	}
	h3 {
		margin: 0;
		font-size: 1rem;
	}
	ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		gap: var(--space-2);
		justify-content: space-between;
		align-items: center;
		min-height: var(--tap-target);
	}
	li + li {
		border-top: 1px solid var(--border);
	}
</style>

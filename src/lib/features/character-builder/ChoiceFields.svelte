<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import {
		isShare,
		MOST_CHOSEN,
		type Choice,
		type ChoiceWho
	} from '#lib/core/rules/abilities/ability-parts.ts';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { numberChoices } from '#lib/ui/primitives/number-choices.ts';

	/**
	 * Who an ability chooses and how many (Trevor, 2026-12-23: "could be any number, or
	 * fractional (half rounded up)"; he picked fields on the page over a dialog). Every field is
	 * always there, disabled while the choice doesn't use it, so nothing moves.
	 */
	interface Props {
		/** Absent: the ability chooses no one the fields can read. */
		choice: Choice | undefined;
		onchange: (choice: Choice | undefined) => void;
	}

	let { choice, onchange }: Props = $props();

	const NONE = 'none';
	const ONE_PLAYER: Choice = { who: 'players', count: 1, rounded: 'up', notSelf: false };
	const c = $derived(choice ?? ONE_PLAYER);
	const characters = $derived(c.who === 'characters');

	const WHO: readonly ChoiceWho[] = ['players', 'alive', 'dead', 'characters'];
	const whoOptions = [
		{ value: NONE, label: t('character-builder.openingNone') },
		...WHO.map((value) => ({ value, label: t(`character-builder.choice.${value}`) }))
	];

	const SHARES = ['half', 'third', 'quarter', 'any'] as const;
	const countOptions = $derived([
		...SHARES.map((value) => ({
			value: value as string,
			label: t(`character-builder.choiceCount.${value}`),
			disabled: characters && isShare(value)
		})),
		...numberChoices(1, MOST_CHOSEN, typeof c.count === 'number' ? c.count : 1).map((n) => ({
			value: String(n),
			label: String(n)
		}))
	]);
	const roundedOptions = (['up', 'down'] as const).map((value) => ({
		value,
		label: t(`character-builder.rounded.${value}`)
	}));

	function pickWho(value: string) {
		if (value === NONE) return onchange(undefined);
		const who = value as ChoiceWho;
		// Characters come in no shares, and "not yourself" is a player.
		if (who === 'characters')
			return onchange({ ...c, who, count: isShare(c.count) ? 1 : c.count, notSelf: false });
		onchange({ ...c, who });
	}

	function pickCount(value: string) {
		const share = SHARES.find((s) => s === value);
		onchange({ ...c, count: share ?? Number(value) });
	}
</script>

<div class="choice">
	<div class="who">
		<Select
			label={t('character-builder.choice')}
			value={choice ? c.who : NONE}
			options={whoOptions}
			onChange={pickWho}
		/>
	</div>
	<Select
		label={t('character-builder.choiceCount')}
		value={String(c.count)}
		options={countOptions}
		disabled={!choice}
		onChange={pickCount}
	/>
	<Select
		label={t('character-builder.rounded')}
		value={c.rounded}
		options={roundedOptions}
		disabled={!choice || !isShare(c.count)}
		onChange={(rounded: 'up' | 'down') => onchange({ ...c, rounded })}
	/>
</div>
<Toggle
	label={t('character-builder.notSelf')}
	checked={c.notSelf}
	disabled={!choice || characters}
	onChange={(notSelf) => onchange({ ...c, notSelf })}
/>

<style>
	.choice {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-3);
	}
	.who {
		grid-column: 1 / -1;
	}
</style>

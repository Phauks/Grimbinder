<script lang="ts">
	import type { DicePictures, SidePictures } from '#lib/core/dice-sets/dice-set-file.ts';
	import { DICE_LOOKS, type DiceLook } from '#lib/core/open-table/dice-looks.ts';
	import { PIECE_COLOURS } from '#lib/core/open-table/piece-colours.ts';
	import type { PlainMessageKey } from '#lib/i18n/catalog.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import ColourSwatches from '#lib/ui/primitives/ColourSwatches.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SettingColor from '#lib/ui/settings/SettingColor.svelte';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import SettingSelect from '#lib/ui/settings/SettingSelect.svelte';
	import { DEFAULT_NUMBERS, type DiceDraft } from './dice-sets.svelte.ts';
	import ivory from './looks/look-ivory.webp';
	import marble from './looks/look-marble.webp';
	import metal from './looks/look-metal.webp';
	import plain from './looks/look-plain.webp';
	import resin from './looks/look-resin.webp';
	import wood from './looks/look-wood.webp';
	import { sidePicture } from './side-picture.ts';

	/**
	 * What dice are made of, as small pictures, then what is on those with six sides and their
	 * colours (plan M249; Trevor, 2027-01-01, picked "B: Six looks plus your own dice"). The same
	 * fields in Theme > Dice and in the maker; whoever shows them has the preview beside them.
	 */
	interface Props {
		draft: DiceDraft;
		onchange: (draft: DiceDraft) => void;
		/** A set from the Library is in use, which is changed there. */
		disabled?: boolean;
	}
	let { draft, onchange, disabled = false }: Props = $props();

	const LOOKS: Record<DiceLook, { name: PlainMessageKey; picture: string }> = {
		plain: { name: 'settings.theme.dicePlain', picture: plain },
		resin: { name: 'settings.theme.diceResin', picture: resin },
		marble: { name: 'settings.theme.diceMarble', picture: marble },
		wood: { name: 'settings.theme.diceWood', picture: wood },
		metal: { name: 'settings.theme.diceMetal', picture: metal },
		ivory: { name: 'settings.theme.diceIvory', picture: ivory }
	};
	const SIDES = [0, 1, 2, 3, 4, 5];
	const ON_SIDES = ['dots', 'pictures'] as const;

	const six = $derived(draft.sides?.[6]);
	const off = $derived(disabled || !draft.pictured);
	let busy = $state(false);
	let input = $state<HTMLInputElement>();
	/** The side a picture is being chosen for. */
	let at = 0;

	function put(side: number, picture: SidePictures[number]) {
		const next = SIDES.map((i) => (i === side ? picture : (six?.[i] ?? null)));
		const sides = { ...draft.sides, 6: next };
		if (!next.some(Boolean)) delete (sides as DicePictures)[6];
		onchange({ ...draft, sides });
	}

	async function picked(event: Event & { currentTarget: HTMLInputElement }) {
		const from = event.currentTarget;
		const file = from.files?.[0];
		from.value = '';
		if (!file) return;
		const side = at;
		busy = true;
		try {
			put(side, await sidePicture(file));
		} catch {
			toast(t('nomination-clock.problem.unreadable'));
		} finally {
			busy = false;
		}
	}
</script>

<div class="looks">
	<ChoiceGroup
		label={t('dice-sets.look')}
		hideLabel
		layout="tiles"
		value={draft.look}
		options={DICE_LOOKS.map((value) => ({ value, label: t(LOOKS[value].name) }))}
		onChange={(look) => onchange({ ...draft, look })}
		{disabled}
		testid="dice-looks"
	>
		{#snippet item({ value, label })}
			<img src={LOOKS[value].picture} alt="" width="192" height="96" />
			{label}
		{/snippet}
	</ChoiceGroup>
</div>
<SettingSelect
	label={t('dice-sets.onSix')}
	value={draft.pictured ? 'pictures' : 'dots'}
	options={ON_SIDES.map((value) => ({ value, label: t(`dice-sets.onSix.${value}`) }))}
	onChange={(value) => onchange({ ...draft, pictured: value === 'pictures' })}
	{disabled}
/>
<div class="sides" role="group" aria-label={t('dice-sets.sides')}>
	{#each SIDES as side (side)}
		{@const picture = six?.[side]?.picture}
		<div class="side">
			<button
				type="button"
				aria-label={t(picture ? 'dice-sets.changeSide' : 'dice-sets.chooseSide', { n: side + 1 })}
				disabled={off || busy}
				onclick={() => {
					at = side;
					input?.click();
				}}
				data-testid="dice-side-{side + 1}"
				>{#if picture}<img src={picture} alt="" />{:else}{side + 1}{/if}</button
			>
			<DeleteButton
				label={t('dice-sets.clearSide', { n: side + 1 })}
				disabled={off || busy || !picture}
				onclick={() => put(side, null)}
			/>
		</div>
	{/each}
	<input
		bind:this={input}
		type="file"
		accept="image/png,image/jpeg,image/webp"
		hidden
		onchange={picked}
		data-testid="dice-side-file"
	/>
</div>
<SettingRow
	label={t('dice-sets.colour')}
	layout="stacked"
	onReset={disabled ? undefined : () => onchange({ ...draft, colour: undefined })}
	isDefault={!draft.colour}
>
	{#snippet control()}
		<div class="colours">
			<ColourSwatches
				label={t('dice-sets.colour')}
				customLabel={t('open-table.colour.any')}
				options={PIECE_COLOURS.map(({ id, colour }) => ({
					value: colour,
					label: t(`open-table.colour.${id}`),
					colour
				}))}
				value={draft.colour}
				onChange={(colour) => onchange({ ...draft, colour })}
				clearable
				{disabled}
				grid
			/>
		</div>
	{/snippet}
</SettingRow>
<SettingColor
	label={t('dice-sets.numbers')}
	value={draft.numbers ?? DEFAULT_NUMBERS}
	custom={!!draft.numbers}
	onChange={(numbers) => onchange({ ...draft, numbers })}
	onReset={() => onchange({ ...draft, numbers: undefined })}
	{disabled}
/>

<style>
	.looks {
		padding-block: var(--space-2);
	}
	.looks img {
		display: block;
		width: 100%;
		height: auto;
	}
	.sides {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-2);
		padding-block: var(--space-2);
	}
	.side {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-1);
	}
	.side button:first-child {
		display: grid;
		place-items: center;
		box-sizing: border-box;
		inline-size: 3.5rem;
		min-inline-size: var(--tap-target);
		aspect-ratio: 1;
		padding: var(--space-1);
		border: var(--card-border);
		border-radius: var(--card-radius);
		background: var(--choice-background);
		color: var(--on-surface);
		font: inherit;
		cursor: pointer;
	}
	.side button:first-child:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.side img {
		inline-size: 100%;
		block-size: 100%;
		object-fit: contain;
	}
	.colours {
		--swatch-columns: 5;
	}
</style>

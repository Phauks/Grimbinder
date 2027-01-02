<script lang="ts">
	import { DICE_LOOKS, type DiceLook } from '#lib/core/open-table/dice-looks.ts';
	import type { PlainMessageKey } from '#lib/i18n/catalog.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import ivory from './dice/look-ivory.webp';
	import marble from './dice/look-marble.webp';
	import metal from './dice/look-metal.webp';
	import plain from './dice/look-plain.webp';
	import resin from './dice/look-resin.webp';
	import wood from './dice/look-wood.webp';

	/**
	 * What this person's dice are made of (plan M249; Trevor, 2027-01-01: "I would enjoy allowing
	 * theming for dice"), as small pictures. Each die keeps its own colour, and the table beside
	 * it is the preview.
	 */
	const LOOKS: Record<DiceLook, { name: PlainMessageKey; picture: string }> = {
		plain: { name: 'settings.theme.dicePlain', picture: plain },
		resin: { name: 'settings.theme.diceResin', picture: resin },
		marble: { name: 'settings.theme.diceMarble', picture: marble },
		wood: { name: 'settings.theme.diceWood', picture: wood },
		metal: { name: 'settings.theme.diceMetal', picture: metal },
		ivory: { name: 'settings.theme.diceIvory', picture: ivory }
	};
</script>

<div class="looks">
	<ChoiceGroup
		label={t('settings.theme.dice')}
		hideLabel
		layout="tiles"
		value={preferences.current.diceLook}
		options={DICE_LOOKS.map((value) => ({ value, label: t(LOOKS[value].name) }))}
		onChange={(diceLook) => preferences.update({ diceLook })}
		testid="dice-looks"
	>
		{#snippet item({ value, label })}
			<img src={LOOKS[value].picture} alt="" width="192" height="96" />
			{label}
		{/snippet}
	</ChoiceGroup>
</div>

<style>
	.looks {
		padding-block: var(--space-2);
	}
	img {
		display: block;
		width: 100%;
		height: auto;
	}
</style>

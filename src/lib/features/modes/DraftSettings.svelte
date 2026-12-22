<script lang="ts">
	import { JINXED_PAIRS, type GameMode } from '#lib/core/modes/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import SettingSelect from '#lib/ui/settings/SettingSelect.svelte';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import type { DraftChoices } from './draft-choices.ts';

	/** New game's settings for a game mode that drafts characters. */
	interface Props {
		/** The mode's own draft, whose defaults show until changed. */
		draft: Extract<GameMode['setup']['assignment'], { kind: 'draft' }>;
		choices: DraftChoices;
	}

	let { draft, choices = $bindable() }: Props = $props();

	function set(change: Partial<DraftChoices>) {
		choices = { ...choices, ...change };
	}
</script>

<SettingToggle
	label={t('modes.roleRecycling')}
	description={t('modes.roleRecyclingHint')}
	checked={choices.roleRecycling ?? draft.recycleUnchosen}
	onChange={(on) => set({ roleRecycling: on })}
/>
<SettingSelect
	label={t('modes.jinxedPairs')}
	value={choices.jinxedPairs}
	defaultValue="allow"
	options={JINXED_PAIRS.map((value) => ({
		value,
		label: t(`modes.jinxedPairs.${value}`)
	}))}
	onChange={(v) => set({ jinxedPairs: v })}
/>
<SettingToggle
	label={t('modes.ivoryDraft')}
	description={t('modes.ivoryDraftHint')}
	checked={choices.ivoryDraft}
	onChange={(on) => set({ ivoryDraft: on })}
/>
<SettingToggle
	label={t('modes.marionette')}
	description={t('modes.marionetteHint')}
	checked={choices.marionette}
	onChange={(on) => set({ marionette: on })}
/>
<SettingToggle
	label={t('modes.oneTypePerOffer')}
	description={t('modes.oneTypePerOfferHint')}
	checked={choices.oneTypePerOffer ?? draft.oneTypePerOffer}
	onChange={(on) => set({ oneTypePerOffer: on })}
/>
<SettingToggle
	label={t('modes.dealsRequired')}
	description={t('modes.dealsRequiredHint')}
	checked={choices.dealsRequired}
	onChange={(on) => set({ dealsRequired: on })}
/>

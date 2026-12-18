<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';

	/**
	 * How the table plays (Trevor, 2026-12-18: "If everyone had their own computer the one phone
	 * doesn't make sense. Design for multiple options"): one phone passed round, each player's own
	 * phone at the table, or online with everyone on their own computer. The rules take each
	 * player's choices in any order, so all three run the same game; the last two are listed,
	 * switched off, until they are built, so nothing moves when they arrive.
	 */
	const OPTIONS = ['phone', 'devices', 'online'] as const;
	const value = 'phone';
</script>

<PageSection title={t('one-night.playedOn')}>
	<Select
		label={t('one-night.playedOn')}
		hideLabel
		{value}
		options={OPTIONS.map((on) => ({
			value: on,
			label: t(`one-night.on.${on}`),
			description: t(`one-night.on.${on}Line`),
			disabled: on !== value
		}))}
		testid="played-on"
	/>
</PageSection>

<script lang="ts">
	import { markWord, wordMark } from '#lib/core/profile/plan-mark.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { planMarkLabel } from '#lib/ui/seating/plan-mark-label.ts';
	import SettingSelect from '#lib/ui/settings/SettingSelect.svelte';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import { supportStatus } from './support-status.svelte.ts';

	/**
	 * Whether the gold Supporter or Pro label shows by this player's name (plan M196): off until
	 * they turn it on. Turning it off always works, also once their Pro has ended. With words from
	 * codes (plan M216), which one shows.
	 */
	const asked = $derived(playerSettings.current.showMark);
	const words = $derived(account.user?.marks ?? []);
	const plan = $derived(supportStatus.current?.mark);

	type Choice = 'none' | 'plan' | ReturnType<typeof wordMark>;
	const choice = $derived<Choice>(
		asked === true ? 'plan' : asked && words.includes(asked) ? wordMark(asked) : 'none'
	);
	const options = $derived<{ value: Choice; label: string }[]>([
		{ value: 'none', label: t('common.none') },
		...(plan || asked === true
			? [
					{
						value: 'plan' as const,
						label: plan ? planMarkLabel(plan) : t('support.supporter')
					}
				]
			: []),
		...words.map((word) => ({ value: wordMark(word), label: word }))
	]);
	const show = (picked: Choice) =>
		playerSettings.update({
			showMark: picked === 'none' ? undefined : picked === 'plan' || markWord(picked)
		});
</script>

{#if words.length}
	<SettingSelect
		label={t('support.mark.which')}
		description={t('support.mark.who')}
		value={choice}
		{options}
		onChange={show}
	/>
{:else}
	<SettingToggle
		label={t('support.mark.show')}
		description={t('support.mark.who')}
		checked={asked === true}
		disabled={asked !== true && !plan}
		onChange={(on) => show(on ? 'plan' : 'none')}
	/>
{/if}

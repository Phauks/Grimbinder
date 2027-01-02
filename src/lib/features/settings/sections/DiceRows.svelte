<script lang="ts">
	import { diceSets, myDice } from '#lib/features/dice-sets/dice-sets.svelte.ts';
	import DiceSetFields from '#lib/features/dice-sets/DiceSetFields.svelte';
	import { openSearch } from '#lib/features/workshop/search-kind.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SettingSelect from '#lib/ui/settings/SettingSelect.svelte';

	/**
	 * The dice this person sees, in any game (plan M249; Trevor, 2027-01-01: "I would enjoy allowing
	 * theming for dice", "Allow users to create dice sets as well"): a set from the Library, or
	 * their own, put together here and kept as a set with Save to Library. The table beside it is
	 * the preview.
	 */
	$effect(() => {
		void myDice.load();
	});
	const OWN = 'own';
	const PREFIX = 'set:';
	let saving = $state(false);
	const draft = $derived(myDice.set ? { ...myDice.set, pictured: !!myDice.set.sides } : myDice.own);
</script>

<SettingSelect
	label={t('dice-sets.setting')}
	value={myDice.set ? `${PREFIX}${myDice.set.id}` : OWN}
	options={[
		{ value: OWN, label: t('dice-sets.own') },
		...diceSets.list.map(({ id, name }) => ({ value: `${PREFIX}${id}`, label: name }))
	]}
	defaultValue={OWN}
	onChange={(choice) =>
		preferences.update({ diceSet: choice === OWN ? '' : choice.slice(PREFIX.length) })}
	action={{
		value: 'find',
		label: t('dice-sets.find'),
		run: () => {
			openSearch('dice-set');
		}
	}}
/>
<DiceSetFields
	{draft}
	disabled={!!myDice.set}
	onchange={(next) => void myDice.change(next).catch(() => toast(t('dice-sets.problem.not-saved')))}
/>
<div class="save">
	<Button icon="save" disabled={!!myDice.set} onclick={() => (saving = true)}
		>{t('dice-sets.save')}</Button
	>
</div>
{#if saving}<LazyDialog
		load={() => import('#lib/features/dice-sets/DiceMaker.svelte')}
		bind:open={saving}
		from={myDice.own}
	/>{/if}

<style>
	.save {
		display: grid;
		padding-block: var(--space-3);
	}
</style>

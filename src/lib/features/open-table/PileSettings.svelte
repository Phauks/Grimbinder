<script lang="ts">
	import {
		lookingThrough,
		LOOKINGS,
		PILE_JOBS,
		usualLooking,
		type Looking,
		type PileJob,
		type PileUse
	} from '#lib/core/open-table/pile-use.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';

	/**
	 * What a pile is for, whose it is and what looking through it shows. Each is off where a pile
	 * like this has no use for it.
	 */
	interface Props {
		use: PileUse | undefined;
		people: readonly { id: string; name?: string }[];
		disabled: boolean;
		onchange: (use: PileUse | undefined) => void;
	}
	let { use, people, disabled, onchange }: Props = $props();

	const ALL = '';
	const owners = $derived([
		{ value: ALL, label: t('open-table.everyone') },
		...people.flatMap(({ id, name }) => (name ? [{ value: id, label: name }] : [])),
		...(use?.whose && !people.some(({ id, name }) => name && id === use.whose)
			? [{ value: use.whose, label: t('open-table.whoLeft') }]
			: [])
	]);

	function job(as: PileJob | 'plain') {
		if (as === 'plain') return onchange(undefined);
		// What looking shows starts as is usual for the new job.
		const { looking: _looking, refill, ...rest } = use ?? {};
		void _looking;
		onchange({ ...rest, as, ...(as === 'draw' && refill ? { refill } : {}) });
	}
	function change(to: Partial<PileUse>) {
		if (!use) return;
		const next = { ...use, ...to };
		const { looking, whose, own, refill, as } = next;
		onchange({
			as,
			...(looking && looking !== usualLooking(as) ? { looking } : {}),
			...(whose ? { whose, ...(own ? { own } : {}) } : {}),
			...(refill ? { refill } : {})
		});
	}
</script>

<div class="settings" data-testid="pile-settings">
	<Select
		label={t('open-table.usedAs')}
		value={use?.as ?? 'plain'}
		options={([...PILE_JOBS, 'plain'] as const).map((value) => ({
			value,
			label: t(`open-table.pile.${value}`)
		}))}
		fromRoom
		{disabled}
		onChange={job}
		testid="pile-used-as"
	/>
	<Select
		label={t('open-table.belongsTo')}
		value={use?.whose ?? ALL}
		options={owners}
		fromRoom
		disabled={disabled || !use}
		onChange={(whose) => change({ whose: whose || undefined })}
		testid="pile-belongs-to"
	/>
	<Select
		label={t('open-table.looking')}
		value={lookingThrough(use)}
		options={LOOKINGS.map((value: Looking) => ({
			value,
			label: t(`open-table.looking.${value}`)
		}))}
		fromRoom
		disabled={disabled || !use}
		onChange={(looking) => change({ looking })}
		testid="pile-looking"
	/>
	<Select
		label={t('open-table.whoLooks')}
		value={use?.own ? 'own' : 'all'}
		options={[
			{ value: 'all', label: t('open-table.everyone') },
			{ value: 'own', label: t('open-table.itsPlayer') }
		]}
		fromRoom
		disabled={disabled || !use?.whose}
		onChange={(who) => change({ own: who === 'own' ? true : undefined })}
		testid="pile-who-looks"
	/>
	<Toggle
		label={t('open-table.refill')}
		checked={!!use?.refill}
		fromRoom
		disabled={disabled || use?.as !== 'draw'}
		onChange={(on) => change({ refill: on ? true : undefined })}
	/>
</div>

<style>
	.settings {
		display: grid;
		gap: var(--space-4);
	}
</style>

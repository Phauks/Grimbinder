<script lang="ts">
	import { versionLabel } from '#lib/core/workshop/workshop-version.ts';
	import { newestFor, type WorkshopPage } from '#lib/core/workshop/workshop.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Select from '#lib/ui/primitives/Select.svelte';

	/**
	 * Which version an item's page downloads and plays (Trevor, 2026-12-22, mockups-13): Latest,
	 * or for a beta tester its beta. Anyone else may enter a beta code here. An item with no beta
	 * never mentions one (Trevor, 2026-12-24: "Versions shouldn't have Beta unless actually set").
	 */
	interface Props {
		/** None until the item arrives; the control keeps its place. */
		page: WorkshopPage | undefined;
		beta: boolean;
		onChange: (beta: boolean) => void;
		onEnterCode: () => void;
	}
	let { page, beta, onChange, onEnterCode }: Props = $props();

	type Channel = 'latest' | 'beta' | 'code';
	const newestBeta = $derived(page && newestFor(page, true));
	const hasBeta = $derived(page !== undefined && newestBeta !== page.item.version);
	const options = $derived<{ value: Channel; label: string; description?: string }[]>([
		{
			value: 'latest',
			label: page
				? t('workshop.channel.latest', { version: versionLabel(page.item.version) })
				: t('workshop.latest')
		},
		...(hasBeta
			? [
					{
						value: 'beta' as const,
						label: t('workshop.channel.beta', { version: versionLabel(newestBeta ?? 0) }),
						description: t('workshop.channel.betaNote')
					}
				]
			: [])
	]);
</script>

<Select
	label={t('workshop.fact.version')}
	testid="workshop-channel"
	value={beta && hasBeta ? 'beta' : 'latest'}
	{options}
	disabled={!page || page.hidden}
	action={page?.takesCode && !page.tester
		? { value: 'code', label: t('workshop.beta.enter'), run: onEnterCode }
		: undefined}
	onChange={(channel) => onChange(channel === 'beta')}
/>

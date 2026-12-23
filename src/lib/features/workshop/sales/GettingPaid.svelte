<script lang="ts">
	import type { SellerInfo } from '#lib/core/payments/sales.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import { sellerPage } from '../workshop-api.ts';

	/** Whether this account can be paid for what it sells, on My items, and the page to set it up. */
	let { selling }: { selling: SellerInfo } = $props();

	let busy = $state(false);
	const seller = $derived(selling.seller);
	const button = $derived(
		seller === 'none'
			? t('sales.seller.start')
			: seller === 'checking'
				? t('sales.seller.continue')
				: t('sales.seller.open')
	);

	async function open() {
		if (!(await ensureAdult('workshop-sales'))) return;
		busy = true;
		try {
			location.assign((await sellerPage()).url);
		} catch (e) {
			toast(t('sales.failed'), errorMessage(e));
			busy = false;
		}
	}
</script>

<PageSection title={t('sales.selling')} card>
	<SettingRow
		label={t('sales.seller')}
		description={t(`sales.seller.${seller}`)}
		descriptionTestid="workshop-selling"
	>
		{#snippet control()}
			<Button variant="quiet" disabled={busy} onclick={() => void open()}>{button}</Button>
		{/snippet}
	</SettingRow>
</PageSection>

<script lang="ts">
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import FactList from '#lib/ui/layout/FactList.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
</script>

<!-- What other people's apps can do with ours; the calls themselves are on Developer API. -->
<PageSection title={t('extensions.own.title')}>
	<FactList
		facts={[
			{ icon: 'api', name: t('extensions.own.calls'), text: t('extensions.own.calls.text') },
			{ icon: 'account', name: t('extensions.own.use'), text: t('developers.keys.text') }
		]}
	/>
	<div class="row">
		<Button variant="accent" icon="api" href={resolve('/developer-api')}
			>{t('developers.title')}</Button
		>
		<Button icon="account" href={resolve('/account/api-keys')}>{t('developers.keys')}</Button>
	</div>
</PageSection>

<style>
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		padding-block-start: var(--space-3);
	}
</style>

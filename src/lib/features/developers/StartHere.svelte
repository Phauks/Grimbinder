<script lang="ts">
	import { resolve } from '$app/paths';
	import { API_STATUSES, API_VERSION, KEY_HEADER } from '#lib/core/api-guide/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Panel from '#lib/ui/layout/Panel.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';

	/** From no key to a first answer, in three steps. */
</script>

<Panel>
	<PageSection title="1. {t('developers.makeKey')}" card>
		<div class="make">
			<p>{t('developers.makeKey.text')}</p>
			<Button variant="accent" icon="lock" href={resolve('/account/api-keys')}
				>{t('api-keys.title')}</Button
			>
		</div>
	</PageSection>
	<PageSection title="2. {t('developers.sendKey')}" card>
		<div class="step">
			<p>{t('developers.sendKey.text')}</p>
			<code class="header">{KEY_HEADER}</code>
			<p>{t('developers.sendKey.where')}</p>
		</div>
	</PageSection>
	<PageSection title="3. {t('developers.readAnswer')}" card>
		<div class="step">
			<p>{t('developers.readAnswer.text')}</p>
			<dl>
				{#each API_STATUSES as [status, means] (status)}
					<div>
						<dt><code>{status}</code></dt>
						<dd>{means}</dd>
					</div>
				{/each}
			</dl>
		</div>
	</PageSection>
	<PageSection title={t('developers.version', { version: API_VERSION })} card>
		<p>{t('developers.versionPromise', { version: API_VERSION })}</p>
	</PageSection>
</Panel>

<style>
	p {
		margin: 0;
	}
	.make {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
	}
	.make p {
		flex: 1 1 18rem;
	}
	.step {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}
	.header {
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		overflow-wrap: anywhere;
	}
	dl {
		margin: 0;
	}
	dl div {
		display: flex;
		gap: var(--space-3);
		padding-block: var(--space-2);
		border-top: 1px solid var(--border);
	}
	dt {
		flex: none;
		font-weight: 700;
	}
	dd {
		margin: 0;
	}
</style>

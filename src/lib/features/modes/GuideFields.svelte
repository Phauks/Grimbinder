<script lang="ts">
	import type { GuideField, GuideKind } from '#lib/core/modes/guide-fields.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * The fields of one object of a file, one under another: its name and type, whether it is
	 * required, what it means and the values it takes. Every file guide draws its fields here.
	 */
	interface Props {
		fields: readonly GuideField[];
		/** The object's shapes told apart by `kind`, each with the fields it adds. */
		kinds?: readonly GuideKind[];
		/** The path of the object they are in, where fields are named by their whole path. */
		parent?: string;
		/** The field a link opened the guide at, marked. */
		target?: string;
	}
	let { fields: all, kinds = [], parent = '', target }: Props = $props();
</script>

{#snippet rows(fields: readonly GuideField[])}
	<dl class="fields">
		{#each fields as f (f.name)}
			{@const field = parent ? `${parent}.${f.name}` : f.name}
			<div class="field" data-guide-field={field} data-target={target === field ? '' : undefined}>
				<dt>
					<code class="name">{f.name}</code>
					<span class="muted">{f.type}</span>
					{#if f.required}<span class="muted need">{t('modes.guide.colRequired')}</span>{/if}
				</dt>
				<dd>
					{f.about}
					{#if f.values && f.values.length > 1}
						<span class="values">
							<span class="visually-hidden">{t('modes.guide.values')}</span>
							{#each f.values as v (v)}<code>{v}</code>{/each}
						</span>
					{/if}
				</dd>
			</div>
		{/each}
	</dl>
{/snippet}

{#if all.length > 0}{@render rows(all)}{/if}
{#each kinds as k (k.kind)}
	<div class="kind">
		<h4><code>"kind": "{k.kind}"</code></h4>
		<p>{k.about}</p>
		{#if k.fields.length > 0}{@render rows(k.fields)}{/if}
	</div>
{/each}

<style>
	.kind {
		display: grid;
		gap: var(--space-2);
	}
	h4,
	p {
		margin: 0;
	}
	h4 {
		font-size: 1rem;
	}
	.fields {
		margin: 0;
	}
	.field {
		display: grid;
		gap: var(--space-1);
		padding-block: var(--space-3);
		border-top: 1px solid var(--border);
	}
	.field:first-child {
		border-top: 0;
		padding-top: 0;
	}
	.field:last-child {
		padding-bottom: 0;
	}
	dt {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: var(--space-2);
	}
	dd {
		margin: 0;
	}
	.name {
		font-weight: 600;
		color: var(--heading);
		overflow-wrap: anywhere;
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
	.need {
		margin-inline-start: auto;
	}
	.field[data-target] {
		background: var(--accent-wash);
	}
	/* The muted colour is too faint on the mark's tint. */
	.field[data-target] .muted {
		color: inherit;
	}
	.values {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
		margin-top: var(--space-2);
	}
	.values code {
		padding: 0 var(--space-1);
		overflow-wrap: anywhere;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		font-size: 0.85em;
	}
</style>

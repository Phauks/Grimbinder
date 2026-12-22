<script lang="ts">
	import type { GuideField } from '#lib/core/modes/guide-fields.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * The fields of one object of a file, one under another: its name and type, whether it is
	 * required, what it means and the values it takes. Every file guide draws its fields here.
	 */
	interface Props {
		fields: readonly GuideField[];
		/** The path of the object they are in, where fields are named by their whole path. */
		parent?: string;
		/** The field a link opened the guide at, marked. */
		target?: string;
	}
	let { fields, parent = '', target }: Props = $props();
</script>

{#if fields.length > 0}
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
{/if}

<style>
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

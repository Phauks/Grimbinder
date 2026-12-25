<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CopyButton from '#lib/ui/share/CopyButton.svelte';
	import ObsPicture from './ObsPicture.svelte';
	import {
		namedParts,
		OBS_CHECKED,
		OBS_WEBSITE,
		obsCheckedOn,
		obsHelp,
		obsSteps
	} from './obs-steps.ts';

	/**
	 * How to set up OBS to stream a game, step by step: in the streamer's own window, with their
	 * link to copy, and on the Set up OBS page, for before a game.
	 */
	interface Props {
		/** The streamer's own link; left out on the page, which no game is behind. */
		link?: string;
	}
	let { link }: Props = $props();
	const steps = $derived(obsSteps());
	const help = $derived(obsHelp());
</script>

{#snippet words(text: string)}
	{#each namedParts(text) as { text: part, named }, i (i)}{#if named}<strong>{part}</strong
			>{:else}{part}{/if}{/each}
{/snippet}

<div class="guide" data-testid="obs-steps">
	<ol>
		{#each steps as { part, title, text } (part)}
			<li>
				<h3>{title}</h3>
				<ObsPicture of={part} />
				<p>{@render words(text)}</p>
				{#if part === 'get'}
					<Button variant="quiet" icon="openInNewTab" href={`${OBS_WEBSITE}/download`}
						>{t('obs.get')}</Button
					>
				{:else if part === 'fill' && link}
					<CopyButton
						labelled
						label={t('stream.copy')}
						text={link}
						failed={t('stream.copyFailed')}
					/>
				{/if}
			</li>
		{/each}
	</ol>
	<dl>
		{#each help as { when, text } (when)}
			<div>
				<dt>{when}</dt>
				<dd>{@render words(text)}</dd>
			</div>
		{/each}
	</dl>
	<div class="checked">
		<p data-testid="obs-checked">
			{t('obs.checked', {
				version: OBS_CHECKED.version,
				system: OBS_CHECKED.system,
				date: obsCheckedOn()
			})}
		</p>
		<Button variant="quiet" icon="website" href={OBS_WEBSITE}>{t('obs.website')}</Button>
	</div>
</div>

<style>
	.guide {
		container-type: inline-size;
		display: grid;
		gap: var(--space-4);
	}
	ol {
		display: grid;
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		counter-reset: step;
		list-style: none;
	}
	@container (min-width: 36rem) {
		ol {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@container (min-width: 52rem) {
		ol {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	li {
		display: grid;
		align-content: start;
		justify-items: start;
		gap: var(--space-2);
		counter-increment: step;
	}
	li > :global(.obs) {
		inline-size: 100%;
	}
	h3 {
		margin: 0;
		font-size: 1.05rem;
	}
	h3::before {
		content: counter(step) '. ';
	}
	p,
	dl,
	dd {
		margin: 0;
	}
	p,
	dd {
		color: var(--on-surface-muted);
	}
	strong {
		color: var(--on-surface);
	}
	dl {
		display: grid;
		gap: var(--space-2);
		padding-block-start: var(--space-3);
		border-block-start: 0.06rem solid var(--border);
	}
	dt {
		display: inline;
		font-weight: 600;
	}
	dd {
		display: inline;
	}
	.checked {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-4);
	}
</style>

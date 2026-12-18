<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import BackButton from '#lib/ui/primitives/BackButton.svelte';
	import Popover from '#lib/ui/primitives/Popover.svelte';
	import { glossaryPopover } from './glossary-popover.svelte.ts';
	import { glossaryDialog } from './glossary-dialog.svelte.ts';
	import GlossaryDialog from './GlossaryDialog.svelte';
	import RulebookEntry from './RulebookEntry.svelte';
	import { setTermHandler } from './term-handler.ts';

	const keepOpenOn = (target: Element) => target.closest('.glossary-term') !== null;
	const previous = $derived(glossaryPopover.history.at(-1));
	setTermHandler((term) => {
		if (glossaryPopover.term?.term !== term.term) glossaryPopover.go(term);
	});

	/** The whole Glossary in a dialog, open on this entry (Trevor, 2026-10-16). */
	function openGlossary() {
		const term = glossaryPopover.term;
		glossaryPopover.open = false;
		glossaryDialog.show(term?.id);
	}
</script>

<!--
	The shared overlay for every GlossaryTerm (mounted once, in the layout): the term's
	definition from the game's rulebook. Terms in it open their own entry here.
-->
<Popover
	bind:open={glossaryPopover.open}
	title={glossaryPopover.term?.term ?? ''}
	anchor={glossaryPopover.anchor}
	{keepOpenOn}
>
	{#if glossaryPopover.term}
		{#if previous}
			<BackButton
				label={t('glossary.back', { term: previous.term })}
				onclick={() => glossaryPopover.back()}
			/>
		{/if}
		<RulebookEntry term={glossaryPopover.term} />
		<button type="button" class="open" onclick={openGlossary}
			><Icon name="glossary" /><span>{t('glossary.open')}</span></button
		>
	{/if}
</Popover>
<GlossaryDialog />

<style>
	.open {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
		font-weight: 600;
		--icon-size: 1.1rem;
	}
</style>

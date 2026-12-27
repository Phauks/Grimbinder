<script lang="ts">
	import { sha256Hex } from '#lib/core/codes/hash.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import type { Known } from './kept.ts';

	/**
	 * Says whether a downloaded file is one of ours (Trevor, 2026-12-27: "allow users to use the
	 * app to do the hash check"). The file is read here and goes nowhere.
	 */
	interface Props {
		/** Every file we keep, with what our server says of it. */
		known: Known[];
	}
	let { known }: Props = $props();

	type Said =
		| { kind: 'ask' | 'busy' | 'cant' }
		| { kind: 'ours'; file: string; name: string }
		| { kind: 'not'; file: string };
	let said = $state<Said>({ kind: 'ask' });
	let over = $state(false);
	let input = $state<HTMLInputElement>();
	/** The newest file asked about: an answer for an earlier one is dropped. */
	let asked = 0;

	const LOOK = {
		ask: 'download',
		busy: 'download',
		cant: 'warning',
		ours: 'check',
		not: 'warning'
	} as const;

	async function check(file: File | undefined) {
		if (!file) return;
		const mine = ++asked;
		said = { kind: 'busy' };
		const next = await answer(file);
		if (mine === asked) said = next;
	}

	async function answer(file: File): Promise<Said> {
		// A file of a size we never made can't be ours, however large it is to read.
		const sized = known.filter(({ size }) => size === undefined || size === file.size);
		// "Not ours" tells someone to delete it, so only when every file it could be was compared.
		const not: Said = sized.every(({ hash }) => hash)
			? { kind: 'not', file: file.name }
			: { kind: 'cant' };
		if (!sized.some(({ hash }) => hash)) return not;
		try {
			const hash = await sha256Hex(new Uint8Array(await file.arrayBuffer()));
			const ours = sized.find((each) => each.hash === hash);
			return ours ? { kind: 'ours', file: file.name, name: ours.name } : not;
		} catch {
			return { kind: 'cant' };
		}
	}

	function onDrop(event: DragEvent) {
		event.preventDefault();
		over = false;
		void check(event.dataTransfer?.files[0]);
	}
</script>

<!-- Anywhere on the page, so a missed drop never opens the file in place of the app. -->
<svelte:window
	ondragover={(event) => {
		event.preventDefault();
		over = true;
	}}
	ondragleave={(event) => {
		if (!event.relatedTarget) over = false;
	}}
	ondrop={onDrop}
/>

<div class="check {said.kind}" class:over data-testid="downloads-check">
	<span class="icon"><Icon name={LOOK[said.kind]} /></span>
	<div class="said" role="status">
		{#if said.kind === 'ours'}
			<strong>{t('downloads.check.ours')}</strong>
			<span class="note">{said.name} · {said.file}</span>
		{:else if said.kind === 'not'}
			<strong>{t('downloads.check.not')}</strong>
			<span class="note">{t('downloads.check.notNext')} · {said.file}</span>
		{:else if said.kind === 'cant'}
			<strong>{t('downloads.check.cant')}</strong>
			<span class="note">{t('downloads.check.cantNext')}</span>
		{:else}
			<strong>{t(said.kind === 'busy' ? 'downloads.check.busy' : 'downloads.check.ask')}</strong>
			<span class="note">{t('downloads.check.stays')}</span>
		{/if}
	</div>
	<Button disabled={said.kind === 'busy'} onclick={() => input?.click()}
		>{t('downloads.check.choose')}</Button
	>
	<input
		bind:this={input}
		type="file"
		aria-label={t('downloads.check.ask')}
		hidden
		onchange={() => {
			void check(input?.files?.[0]);
			if (input) input.value = '';
		}}
	/>
</div>

<style>
	.check {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-4);
		border: 1px dashed var(--on-surface-muted); /* px-ok: a hairline */
		border-radius: var(--radius-md);
	}
	.over {
		border-color: var(--accent);
	}
	.ours,
	.not,
	.cant {
		border-style: solid;
	}
	.icon {
		font-size: 1.6rem;
		color: var(--on-surface-muted);
	}
	.ours :is(.icon, strong) {
		color: var(--accent);
	}
	.not .icon {
		color: var(--danger-edge);
	}
	.said {
		display: grid;
	}
	.note {
		overflow: hidden;
		color: var(--on-surface-muted);
		font-size: 0.9rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>

<script lang="ts" generics="P extends { id: string }, I, K extends string">
	import { artPackId } from '#lib/core/art/art-pack.ts';
	import { timestampName } from '#lib/core/timestamp-name.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';

	/**
	 * Adds a pack of files to this device (art packs, sound packs): a pack's own file, or files
	 * picked here (pictures, recordings) and made into a pack under the name typed. The kind of
	 * pack brings its words, how it reads a file and how it makes and keeps a pack.
	 */
	type PackRead = { ok: true; pack: P } | { ok: false; problem: K; where?: string };

	interface Props {
		open?: boolean;
		/** The dialog's words. */
		text: {
			title: string;
			help: string;
			choose: string;
			name: string;
			/** The line once files are read, from what was read. */
			read: (items: I[]) => string;
			/** The line naming the files that were left out. */
			skipped: (names: string) => string;
			problem: (kind: K | 'unreadable', where?: string) => string;
		};
		/** `data-testid` of the dialog's body and of its file input. */
		testid: string;
		filesTestid: string;
		/** File types the picker offers besides a pack's JSON file, such as `image/*`. */
		accept: string;
		maxName: number;
		/** The problem shown when no picked file could be used. */
		noneRead: K;
		/** A pack's own file, parsed. */
		readPack: (json: unknown, size: number) => PackRead;
		/** One picked file made into a part of a pack, or undefined when it can't be. */
		readItem: (file: File) => Promise<I | undefined>;
		/** The pack made from what was read, or why it can't be. */
		makePack: (id: string, name: string, items: I[]) => PackRead;
		/** Keeps the pack on this device. */
		add: (pack: P) => Promise<void>;
		/** Called with the new pack's id once it is added. */
		onadded?: (id: string) => void;
	}

	let {
		open = $bindable(false),
		text,
		testid,
		filesTestid,
		accept,
		maxName,
		noneRead,
		readPack,
		readItem,
		makePack,
		add,
		onadded
	}: Props = $props();

	let input: HTMLInputElement | undefined = $state();
	let name = $state('');
	let items = $state.raw<I[]>([]);
	let skipped = $state.raw<string[]>([]);
	let problem = $state('');
	let busy = $state(false);

	const ready = $derived(items.length > 0 && !busy);

	$effect(() => {
		if (!open) return;
		name = '';
		items = [];
		skipped = [];
		problem = '';
	});

	async function added(read: PackRead) {
		if (!read.ok) {
			problem = text.problem(read.problem, read.where);
			return;
		}
		await add(read.pack);
		open = false;
		onadded?.(read.pack.id);
	}

	async function addFile(file: File) {
		let json: unknown;
		try {
			json = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
		} catch {
			problem = text.problem('unreadable');
			return;
		}
		await added(readPack(json, file.size));
	}

	async function picked(event: Event) {
		const files = [...((event.currentTarget as HTMLInputElement).files ?? [])];
		(event.currentTarget as HTMLInputElement).value = '';
		if (!files.length) return;
		problem = '';
		busy = true;
		try {
			const file = files.find((f) => /\.json$/i.test(f.name) || f.type === 'application/json');
			if (file) return await addFile(file);
			const found: I[] = [];
			const missed: string[] = [];
			for (const f of files) {
				const item = await readItem(f);
				if (item) found.push(item);
				else missed.push(f.name);
			}
			items = found;
			skipped = missed;
			if (!found.length) problem = text.problem(noneRead);
		} finally {
			busy = false;
		}
	}

	async function save() {
		if (!ready) return;
		const shown = name.trim().replace(/\s+/g, ' ').slice(0, maxName) || timestampName();
		const suffix = Math.random().toString(36).slice(2, 6);
		await added(makePack(artPackId(shown, suffix), shown, items));
	}
</script>

<Dialog bind:open title={text.title} description={text.help}>
	<div class="add" data-testid={testid}>
		<Button icon="uploadFile" disabled={busy} onclick={() => input?.click()}>
			{text.choose}
		</Button>
		<input
			bind:this={input}
			type="file"
			accept=".json,application/json,{accept}"
			multiple
			hidden
			onchange={picked}
			data-testid={filesTestid}
		/>
		<TextField label={text.name} bind:value={name} maxlength={maxName} disabled={!items.length} />
		<!-- Always here, so the dialog doesn't grow when files are read. -->
		<p class="result" aria-live="polite">
			{#if problem}<span class="problem">{problem}</span>
			{:else if items.length}{text.read(items)}{:else}&nbsp;{/if}
		</p>
		<p class="result muted">
			{#if skipped.length}{text.skipped(skipped.join(', '))}{:else}&nbsp;{/if}
		</p>
	</div>
	{#snippet actions()}
		<ModalActions onCancel={() => (open = false)} onConfirm={save} disabled={!ready} />
	{/snippet}
</Dialog>

<style>
	.add {
		display: grid;
		gap: var(--space-3);
		justify-items: start;
	}
	.add :global(label),
	.add :global(input:not([hidden])) {
		justify-self: stretch;
	}
	.result {
		margin: 0;
		min-height: 1.4em;
	}
	.problem {
		color: var(--evil-text);
	}
	.muted {
		color: var(--on-surface-muted);
		overflow-wrap: anywhere;
	}
</style>

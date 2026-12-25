<script lang="ts">
	import { untrack } from 'svelte';
	import { rawTests, withTest, type RawTest } from '#lib/core/item-tests/edit-tests.ts';
	import type { AnyItemTest } from '#lib/core/item-tests/format.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import type { Designer } from './designer.svelte.ts';
	import { modeDraft } from './draft.svelte.ts';
	import { scriptGameName, testScripts } from './test-table.ts';

	/**
	 * A test's name and the script it plays on, whose characters its players can be (M100). A
	 * script of its own in the tests file stays as it is until another is chosen.
	 */
	interface Props {
		open: boolean;
		designer: Designer;
		test: AnyItemTest;
	}

	let { open = $bindable(), designer, test }: Props = $props();

	/** A script written out in the file, which the drop-down can only keep. */
	const LIST = 'list';

	const shared = $derived(designer.tests?.script);
	const keyOf = (script: unknown) =>
		script === undefined ? undefined : typeof script === 'string' ? script : LIST;
	const before = untrack(() => keyOf(test.script ?? designer.tests?.script));
	let name = $state(untrack(() => test.name));
	let script = $state(before);
	let deleting = $state(false);

	const game = $derived(designer.baseGame?.id);
	const scripts = $derived([
		...(before === LIST ? [{ value: LIST, label: t('modes.tests.scriptList') }] : []),
		...designer.scripts.map((s) => ({ value: s.id, label: s.name, group: designer.name })),
		// A script of the game's own is played before a bundled one of the same id.
		...testScripts()
			.filter(
				(s) =>
					(!game || s.game === game || s.key === before) &&
					!designer.scripts.some((own) => own.id === s.key)
			)
			.map((s) => ({
				value: s.key,
				label: s.name,
				group: scriptGameName(s)
			}))
	]);

	const next = $derived.by(() => {
		const { script: own, ...rest } = rawTests(designer.testsJson)[designer.openAt] ?? {};
		const chosen = script === before ? own : script === keyOf(shared) ? undefined : script;
		const changed: RawTest = {
			...rest,
			name: name.trim(),
			...(chosen === undefined ? {} : { script: chosen })
		};
		return withTest(designer.testsJson, designer.openAt, changed);
	});

	function save() {
		modeDraft.setTests(next);
		open = false;
	}

	function remove() {
		modeDraft.setTests(withTest(designer.testsJson, designer.openAt, undefined));
		designer.testAt = Math.max(0, designer.openAt - 1);
		open = false;
	}
</script>

<Dialog bind:open title={t('modes.tests.editTest')}>
	<div class="form" data-testid="test-details">
		<TextField label={t('modes.tests.name')} bind:value={name} />
		{#if !designer.tableKind}
			<Select
				label={t('modes.tests.script')}
				value={script}
				options={scripts}
				placeholder={t('common.none')}
				onChange={(v) => (script = v)}
				onClear={shared === undefined ? () => (script = undefined) : undefined}
			/>
		{/if}
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={save}
			disabled={!designer.testsRead(next)}
		>
			{#snippet start()}
				<DeleteButton label={t('modes.tests.removeTest')} onclick={() => (deleting = true)} />
			{/snippet}
		</ModalActions>
	{/snippet}
</Dialog>

<ConfirmDialog
	bind:open={deleting}
	danger
	title={t('modes.tests.removeTest')}
	description={t('modes.tests.removeTestBody', { test: test.name })}
	onConfirm={remove}
/>

<style>
	.form {
		display: grid;
		gap: var(--space-3);
	}
</style>

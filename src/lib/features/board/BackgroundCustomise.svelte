<script lang="ts">
	import { MOVING_BACKGROUNDS, type MovingChoice } from '#lib/core/backgrounds/moving.ts';
	import { STILL_BACKGROUNDS, type StillChoice } from '#lib/core/backgrounds/still.ts';
	import { LayerList } from '#lib/features/background-builder/layer-list.svelte.ts';
	import LayerRows from '#lib/features/background-builder/LayerRows.svelte';
	import LayerSettings from '#lib/features/background-builder/LayerSettings.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BackgroundParams from './BackgroundParams.svelte';
	import { drawnScene, type BackgroundChoice } from './backgrounds.ts';
	import BoardBackdrop from './BoardBackdrop.svelte';

	/**
	 * "Customise" under the background tiles, for the still backgrounds (M72) and the animated
	 * ones (M43), and one made of layers (M201), whose changes stay this board's own copy: always there, so nothing moves, and only usable while one of them is chosen.
	 * It opens that background's settings in a dialog with its own preview; nothing changes on
	 * the board until Confirm.
	 */
	interface Props {
		current: BackgroundChoice | undefined;
		onSave: (choice: BackgroundChoice) => void;
	}
	let { current, onSave }: Props = $props();

	type Draft = ({ kind: 'preset' } & StillChoice) | ({ kind: 'moving' } & MovingChoice);
	const editable = $derived(
		current?.kind === 'preset' || current?.kind === 'moving' || current?.kind === 'layers'
			? current
			: undefined
	);
	const setOf = (choice: Draft) =>
		choice.kind === 'moving' ? MOVING_BACKGROUNDS[choice.id] : STILL_BACKGROUNDS[choice.id];

	let open = $state(false);
	/**
	 * Publishing shares the background as it is set here (Trevor, 2026-12-18): one Workshop item
	 * for each scene, so publishing the same scene again is a new version of it.
	 */
	let publishing = $state(false);
	let draft = $state<Draft>({ kind: 'preset', id: 'felt', params: {} });
	const background = $derived(setOf(draft));
	/** The layers being changed, while the background is made of them. */
	let layered = $state.raw<{ name: string; list: LayerList }>();
	const chosen = $derived(layered?.list.chosen?.layer);
	const nameOf = (choice: NonNullable<typeof editable>) =>
		choice.kind === 'layers' ? choice.name : setOf(choice).label;

	function start() {
		if (!editable) return;
		layered =
			editable.kind === 'layers'
				? { name: editable.name, list: new LayerList($state.snapshot(editable.layers)) }
				: undefined;
		if (editable.kind !== 'layers')
			draft = { ...editable, params: { ...editable.params } } as Draft;
		open = true;
	}

	function confirm() {
		onSave(
			layered
				? { kind: 'layers', name: layered.name, layers: layered.list.layers }
				: ({ ...draft, params: $state.snapshot(draft.params) } as BackgroundChoice)
		);
		open = false;
	}
</script>

<Button variant="quiet" icon="edit" disabled={!editable} onclick={start}>
	{editable ? `Customise ${nameOf(editable)}` : 'Customise a background'}
</Button>

<Dialog bind:open title={`Customise ${layered?.name ?? background.label}`} size="full">
	{#snippet aside()}
		<div class="preview" data-testid="background-preview">
			{#if layered}
				<BoardBackdrop contained layers={layered.list.shown} />
			{:else}
				<BoardBackdrop contained {...drawnScene(draft)} />
			{/if}
		</div>
	{/snippet}
	{#if layered}
		<LayerRows list={layered.list} />
		{#if chosen}<LayerSettings list={layered.list} layer={chosen} headed />{/if}
	{:else}
		<BackgroundParams
			{background}
			params={draft.params}
			onChange={(params) => (draft.params = params as Draft['params'])}
		/>
		<Button variant="quiet" icon="publish" onclick={() => (publishing = true)}>
			{t('workshop.publish.button')}
		</Button>
	{/if}
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={confirm}
			disabled={layered?.list.limit !== undefined}
		/>
	{/snippet}
</Dialog>

{#if publishing}
	<LazyDialog
		load={() => import('#lib/features/workshop/PublishDialog.svelte')}
		bind:open={publishing}
		kind="background"
		itemKey={`background:${draft.kind}:${draft.id}`}
		file={{
			id: `${draft.kind}-${draft.id}`,
			name: background.label,
			scene: { ...draft, params: $state.snapshot(draft.params) }
		}}
		name={background.label}
	/>
{/if}

<style>
	.preview {
		position: relative;
		width: 100%;
		aspect-ratio: 3 / 2;
		overflow: hidden;
		border-radius: var(--radius-md);
		isolation: isolate;
	}
</style>

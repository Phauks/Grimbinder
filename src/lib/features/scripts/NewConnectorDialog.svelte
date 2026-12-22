<script lang="ts">
	import {
		connectorUrl,
		MAX_CONNECTOR_NAME,
		MAX_CONNECTOR_URL,
		type ConnectorFile
	} from '#lib/core/connectors/connector-file.ts';
	import { ALL_RULESETS } from '#lib/core/data/ruleset/index.ts';
	import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import PublishDialog from '#lib/features/workshop/PublishDialog.svelte';

	/**
	 * A new connector (Trevor, 2026-12-18): a name and an https link to a JSON list of scripts,
	 * then Publish, since a connector's list is only read through the Workshop item that holds
	 * its link. Mount it only while open.
	 */
	interface Props {
		open: boolean;
	}

	let { open = $bindable() }: Props = $props();

	let name = $state('');
	let link = $state('');
	let game = $state(MAIN_GAME.id);
	let publishing = $state(false);

	const url = $derived(connectorUrl(link));
	const ok = $derived(name.trim().length > 0 && url !== undefined);
	const gameOptions = ALL_RULESETS.map((r) => ({ value: r.id, label: r.name }));

	/** The file's id, from its link, so publishing the same link again is a new version. */
	const file = $derived<ConnectorFile | undefined>(
		url === undefined
			? undefined
			: {
					id: `connector-${new URL(url).hostname.replace(/[^a-z0-9]+/g, '-')}`,
					name: name.trim(),
					reads: 'scripts',
					url
				}
	);
</script>

<Dialog bind:open title={t('scripts.connectors.newTitle')}>
	<div class="form">
		<TextField
			label={t('scripts.connectors.name')}
			bind:value={name}
			maxlength={MAX_CONNECTOR_NAME}
		/>
		<TextField
			label={t('scripts.connectors.link')}
			type="url"
			bind:value={link}
			maxlength={MAX_CONNECTOR_URL}
			invalid={link.trim() !== '' && url === undefined}
		/>
		<!-- Its room is kept, so nothing below moves when it shows. -->
		<p class="problem" role="alert" class:shown={link.trim() !== '' && url === undefined}>
			{t('scripts.connectors.badLink')}
		</p>
		<Select
			label={t('scripts.connectors.game')}
			value={game}
			options={gameOptions}
			onChange={(value) => (game = value)}
		/>
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => (publishing = true)}
			disabled={!ok}
			confirmLabel={t('scripts.connectors.next')}
		/>
	{/snippet}
</Dialog>

{#if publishing && file}
	<PublishDialog
		bind:open={publishing}
		kind="connector"
		itemKey={`connector:${file.url}`}
		{file}
		name={file.name}
		{game}
	/>
{/if}

<style>
	.form {
		display: grid;
		gap: var(--space-3);
	}
	.problem {
		margin: 0;
		color: var(--on-surface-muted);
		visibility: hidden;
	}
	.problem.shown {
		visibility: visible;
	}
</style>

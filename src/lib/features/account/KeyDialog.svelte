<script lang="ts">
	import { t, intl } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { loadMine, myPublished } from '#lib/features/workshop/workshop-publish.svelte.ts';
	import { accountApi } from './account-api.ts';
	import {
		DEFAULT_EXPIRY,
		KEY_EXPIRY,
		KEY_NAME_MAX,
		type AccountKey,
		type CreateKeyResponse,
		type KeyExpiry
	} from './account-keys.ts';
	import AccessMatrix from './AccessMatrix.svelte';
	import { grantsOf, scopesOf, type Grants } from './key-grants.ts';

	interface Props {
		open: boolean;
		/** The key to edit; a new key when undefined. */
		editing?: AccountKey;
		/** A key was made: its text, shown once. */
		onMade: (made: CreateKeyResponse) => void;
		/** A key was changed. */
		onSaved: (info: AccountKey) => void;
	}

	let { open = $bindable(false), editing, onMade, onSaved }: Props = $props();

	let name = $state('');
	let expires = $state<KeyExpiry | 'keep'>(DEFAULT_EXPIRY);
	let grants = $state<Grants>(grantsOf([]));
	let chosen = $state<'all' | 'chosen'>('all');
	let items = $state<string[]>([]);
	let busy = $state(false);

	// Each opening starts from the key being edited, or from nothing.
	$effect(() => {
		if (!open) return;
		name = editing?.name ?? '';
		expires = editing ? 'keep' : DEFAULT_EXPIRY;
		grants = grantsOf(editing?.scopes ?? []);
		chosen = editing?.items ? 'chosen' : 'all';
		items = [...(editing?.items ?? [])];
		void loadMine();
	});

	const scopes = $derived(scopesOf(grants));
	const ready = $derived(
		name.trim().length > 0 && scopes.length > 0 && (chosen === 'all' || items.length > 0)
	);

	const EXPIRY_WORDS = {
		'30': 'api-keys.expiry.days30',
		'90': 'api-keys.expiry.days90',
		'365': 'api-keys.expiry.days365',
		never: 'api-keys.expiry.never'
	} as const satisfies Record<KeyExpiry, string>;

	const expiryOptions = $derived([
		...(editing
			? [
					{
						value: 'keep' as const,
						label:
							editing.expiresAt === null
								? t('api-keys.keepNever')
								: t('api-keys.keepExpiry', { date: intl.date(editing.expiresAt) })
					}
				]
			: []),
		...KEY_EXPIRY.map((value) => ({ value, label: t(EXPIRY_WORDS[value]) }))
	]);

	const itemOptions = $derived(
		(myPublished() ?? []).map((item) => ({ value: item.id, label: item.name }))
	);

	async function save() {
		if (!ready || busy) return;
		busy = true;
		const request = {
			name: name.trim(),
			scopes,
			items: chosen === 'all' ? null : items
		};
		try {
			if (editing) {
				onSaved(
					await accountApi.updateKey(editing.id, {
						...request,
						...(expires === 'keep' ? {} : { expires })
					})
				);
			} else {
				onMade(
					await accountApi.createKey({
						...request,
						expires: expires === 'keep' ? DEFAULT_EXPIRY : expires
					})
				);
			}
			open = false;
		} catch (e) {
			toast((e as Error).message);
		} finally {
			busy = false;
		}
	}
</script>

<Dialog
	bind:open
	title={editing ? t('api-keys.editTitle', { name: editing.name }) : t('api-keys.new')}
>
	<div class="form">
		<TextField plain label={t('api-keys.name')} bind:value={name} maxlength={KEY_NAME_MAX} />
		<Select
			label={t('api-keys.expires')}
			value={expires}
			options={expiryOptions}
			onChange={(value) => (expires = value)}
		/>
	</div>
	<AccessMatrix bind:grants>
		{#snippet workshopExtra()}
			<div class="applies">
				<Select
					label={t('api-keys.appliesTo')}
					value={chosen}
					options={[
						{ value: 'all' as const, label: t('api-keys.allItems') },
						{ value: 'chosen' as const, label: t('api-keys.chosenItems') }
					]}
					onChange={(value) => (chosen = value)}
				/>
				{#if chosen === 'chosen'}
					<Select
						label={t('api-keys.items')}
						multiple
						values={items}
						options={itemOptions}
						onValuesChange={(values) => (items = values)}
					/>
				{/if}
			</div>
		{/snippet}
	</AccessMatrix>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={save}
			confirmLabel={editing ? t('api-keys.save') : t('api-keys.make')}
			disabled={!ready || busy}
		/>
	{/snippet}
</Dialog>

<style>
	.form {
		display: grid;
		grid-template-columns: 2fr 1fr;
		gap: var(--space-2);
		align-items: end;
	}
	.applies {
		display: grid;
		gap: var(--space-2);
	}
</style>

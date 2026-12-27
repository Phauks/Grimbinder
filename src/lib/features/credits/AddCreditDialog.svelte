<script lang="ts">
	import {
		creditLink,
		MAX_CREDIT_DETAIL,
		MAX_CREDIT_LINK,
		MAX_CREDIT_NAME,
		readOneCredit,
		type Credit,
		type CreditWork
	} from '#lib/core/data/credits.ts';
	import { USERNAME_MAX } from '#lib/core/protocol/account/account-protocol.ts';
	import { accountOf, type CreditAccount } from '#lib/core/workshop/credited-accounts.ts';
	import { groupOf, WORKS_ON } from '#lib/core/workshop/item-credits.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import Combobox from '#lib/ui/primitives/Combobox.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { workName } from './credit-text.ts';

	/**
	 * Names one person on one part of an item, with everything they did on it (plan M210). Someone
	 * already credited is picked from the list, with their link. Mount it only while open.
	 */
	interface Props {
		open: boolean;
		place: string;
		/** The part's name. */
		part: string;
		people: readonly { name: string; link?: string }[];
		/** Whose account each name is. */
		accounts: readonly CreditAccount[];
		onAdd: (credits: Credit[], user: string) => void;
	}
	let { open = $bindable(), place, part, people, accounts, onAdd }: Props = $props();

	const works = $derived<readonly CreditWork[]>(WORKS_ON[groupOf(place) ?? 'item']);
	let name = $state('');
	let user = $state('');
	let link = $state('');
	let detail = $state('');
	let picked = $state<CreditWork[]>([]);
	const did = $derived(works.length === 1 ? [...works] : picked);

	function named(value: string) {
		name = value;
		const known = people.find((person) => person.name === value);
		if (known) link = known.link ?? '';
		user = accountOf(accounts, value)?.user ?? (known ? '' : user);
	}

	/** Most people leave out the https. */
	const address = $derived.by(() => {
		// Their profile is their link.
		const typed = user.trim() ? '' : link.trim();
		return typed && !/^[a-z]+:/i.test(typed) ? `https://${typed}` : typed;
	});
	const linkOk = $derived(!address || creditLink(address) !== undefined);
	/** The details are about the other work when there is any, else about all of it. */
	const made = $derived(
		did.map((work) =>
			readOneCredit({
				name,
				work,
				...(address ? { link: address } : {}),
				...(detail.trim() && (work === 'other' || !did.includes('other')) ? { detail } : {})
			})
		)
	);
	const credits = $derived(made.filter((credit) => credit !== undefined));
	const ok = $derived(made.length > 0 && credits.length === made.length);

	function toggle(work: CreditWork) {
		picked = picked.includes(work) ? picked.filter((other) => other !== work) : [...picked, work];
	}

	function add() {
		if (!ok) return;
		onAdd(credits, user.trim());
		open = false;
	}
</script>

<Dialog bind:open title={t('credits.add', { name: part })} description={t('credits.consent')}>
	<div class="form" data-testid="add-credit">
		<Combobox
			label={t('credits.person')}
			free
			value={name}
			options={people.map((person) => ({ value: person.name, label: person.name }))}
			onChange={(value) => named(value.slice(0, MAX_CREDIT_NAME))}
		/>
		<TextField label={t('credits.username')} bind:value={user} maxlength={USERNAME_MAX} />
		<p>{t('credits.usernameNote')}</p>
		<TextField
			label={t('credits.link')}
			disabled={!!user.trim()}
			bind:value={link}
			type="url"
			placeholder="https://"
			maxlength={MAX_CREDIT_LINK}
			invalid={!linkOk}
		/>
		{#if works.length > 1}
			<fieldset>
				<legend>{t('credits.did')}</legend>
				<div class="chips">
					{#each works as work (work)}
						<Chip pressed={picked.includes(work)} onclick={() => toggle(work)}
							>{workName(work, place)}</Chip
						>
					{/each}
				</div>
			</fieldset>
			<TextField
				label={t('credits.detail')}
				bind:value={detail}
				maxlength={MAX_CREDIT_DETAIL}
				required={picked.includes('other')}
			/>
		{/if}
	</div>
	{#snippet actions()}
		<ModalActions onCancel={() => (open = false)} onConfirm={add} disabled={!ok} />
	{/snippet}
</Dialog>

<style>
	.form {
		display: grid;
		gap: var(--space-3);
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
	fieldset {
		border: 0;
		margin: 0;
		padding: 0;
	}
	legend {
		padding: 0;
		margin-bottom: var(--space-2);
		color: var(--on-surface-muted);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>

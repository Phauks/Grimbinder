<script lang="ts" generics="T">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { Snippet } from 'svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { RowPerson } from '#lib/core/protocol/friends/friends-protocol.ts';
	import PersonAvatar from './PersonAvatar.svelte';

	/**
	 * A list of rows about accounts (plan F1, F9, F10): the Friends page's lists, Send to a
	 * friend and a profile's scripts. Each row is an account's avatar (when it is about one),
	 * its text and its actions at the end; an empty list says what it has none of. Still
	 * loading, it says so on a line as tall as "None", so the buttons under it don't move from
	 * under a finger as the lists arrive.
	 */
	interface Props {
		/** None while the list is still loading. */
		items: readonly T[] | undefined;
		/** Why the list could not load, in place of "Loading…". */
		problem?: string;
		key: (item: T) => string | number;
		testid: string;
		/** What the list has none of. */
		none: { icon: IconSlot; text: string; fill?: boolean };
		/** The account whose avatar leads the row; none for a row about something else. */
		person?: (item: T) => RowPerson | null;
		label: Snippet<[T]>;
		actions?: Snippet<[T]>;
	}

	let { items, problem, key, testid, none, person, label, actions }: Props = $props();
</script>

{#if !items}
	<p class="loading">{problem || t('friends.loading')}</p>
{:else if items.length === 0}
	<NoneState testid="{testid}-none" {...none} />
{:else}
	<ul class="rows" data-testid={testid}>
		{#each items as item (key(item))}
			<li>
				{#if person}<span class="icon"><PersonAvatar person={person(item)} /></span>{/if}
				<span class="label">{@render label(item)}</span>
				{#if actions}<span class="actions">{@render actions(item)}</span>{/if}
			</li>
		{/each}
	</ul>
{/if}

<style>
	/* One row tall, as "None" is. */
	.loading {
		display: flex;
		align-items: center;
		min-height: var(--tap-target);
		margin: 0;
		color: var(--on-surface-muted);
	}
	.rows {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* Rows with dividers, not cards (Trevor's UI rules). */
	.rows li {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap-target);
		padding-block: var(--space-2);
		border-bottom: var(--card-border);
	}
	.rows li:last-child {
		border-bottom: 0;
	}
	.icon {
		display: grid;
		flex: none;
		width: calc(2.5 * var(--icon-size));
		height: calc(2.5 * var(--icon-size));
	}
	.label {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
		font-weight: var(--font-control-weight);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--space-2);
	}
</style>

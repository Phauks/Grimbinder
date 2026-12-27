<script lang="ts">
	import { untrack } from 'svelte';
	import { pathParts, pathText } from '#lib/core/modes/builder.ts';
	import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
	import { personColour } from './person-colour.ts';
	import { sharedDraft } from './shared-draft.svelte.ts';

	/**
	 * Who is in which field of a draft edited with others (plan M214): tells them where this
	 * person is, and draws the others' colours and names on the editor's own rows (`data-path`).
	 * While someone types in a field it is theirs.
	 */
	interface Props {
		/** The editor. */
		root: HTMLElement | undefined;
		/** Where the open file is in the draft's, before each row's path. */
		held: string;
		/** The section in view. */
		current: string;
		/** What the rows are drawn from: they are found again when it changes. */
		drawn: unknown;
	}
	let { root, held, current, drawn }: Props = $props();

	let field = $state.raw<{ path?: string; section?: string }>({});
	$effect(() => {
		if (!root) return;
		// `root` is gone by the time the page closes.
		const editor = root;
		const focused = (event: FocusEvent) => {
			const at = event.target as Element;
			const row = at.closest<HTMLElement>('[data-path]');
			field = {
				path: row && !row.matches('.builder-card') ? row.dataset.path : undefined,
				section: at.closest<HTMLElement>('[data-section]')?.dataset.section
			};
		};
		const left = () => (field = {});
		editor.addEventListener('focusin', focused);
		editor.addEventListener('focusout', left);
		return () => {
			editor.removeEventListener('focusin', focused);
			editor.removeEventListener('focusout', left);
		};
	});
	$effect(() => {
		if (!sharedDraft.online) return;
		const at = field.path === undefined ? undefined : ['file', ...pathParts(held + field.path)];
		const section = field.section ?? current;
		const { nameColour } = playerSettings.current;
		untrack(() => sharedDraft.here(section, at, nameColour));
	});
	$effect(() => {
		if (!root) return;
		void drawn;
		const marked: HTMLElement[] = [];
		for (const { person, path } of sharedDraft.places) {
			const at = pathText(path.slice(1));
			if (!at.startsWith(held)) continue;
			const row = root.querySelector<HTMLElement>(
				`[data-path="${CSS.escape(at.slice(held.length))}"]:not(.builder-card)`
			);
			if (!row) continue;
			row.dataset.person = person.name;
			row.classList.add('person-colour');
			row.style.setProperty('--name-colour', personColour(person, sharedDraft.people));
			row.inert = person.typing === true;
			marked.push(row);
		}
		return () => {
			for (const row of marked) {
				delete row.dataset.person;
				row.classList.remove('person-colour');
				row.style.removeProperty('--name-colour');
				row.inert = false;
			}
		};
	});
</script>

<style>
	/* Where someone else is, in their colour and with their name on the field's corner. */
	:global([data-person]) {
		position: relative;
	}
	:global([data-person] :is(input, textarea, [role='combobox'])) {
		border-color: var(--person-colour);
		box-shadow: 0 0 0 calc(0.12 * var(--u)) var(--person-colour);
	}
	:global([data-person])::after {
		content: attr(data-person);
		position: absolute;
		inset-block-start: calc(var(--tap-target) - 1.35rem);
		inset-inline-end: 0.5rem;
		padding: 0.05rem 0.5rem;
		border-radius: var(--radius-sm) var(--radius-sm) 0 0;
		background: var(--person-colour);
		color: var(--on-person-colour);
		font-size: 0.8rem;
		font-weight: 600;
		pointer-events: none;
	}
	/* A line of a list has no label over it: the name is on its edge, clear of the trash. */
	:global(.text-list [data-person])::after {
		inset-block-start: -0.8rem;
		inset-inline-end: calc(var(--tap-target) + 1rem);
		border-radius: var(--radius-sm);
	}
</style>

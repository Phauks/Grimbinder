<script lang="ts">
	/**
	 * A person's name as plain words, in the colour they picked for it (Trevor, 2026-12-25), for
	 * the places people talk: captions, chat and call faces. The Transcript's pill takes the
	 * same colour through PlayerBadge. With none picked it is the words around it.
	 */
	interface Props {
		name: string;
		/** `#rrggbb` (core/profile/name-colour.ts). */
		colour?: string;
	}

	let { name, colour }: Props = $props();
</script>

<span class={colour ? 'name-ink' : undefined} style:--name-colour={colour} data-testid="name-text"
	>{name}</span
>

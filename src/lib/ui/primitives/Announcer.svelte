<script lang="ts">
	import { announcement } from '#lib/ui/announce.svelte.ts';

	/**
	 * Reads out what `announce()` is given (announce.svelte.ts), once in the root layout.
	 * `aria-live` is written out as well as the role: a dialog hides the rest of the page from
	 * screen readers but leaves boxes marked with it, so news is heard over an open dialog.
	 */
</script>

<div class="visually-hidden" role="status" aria-live="polite" data-testid="announcer">
	{#key announcement.current?.id}<p>{announcement.current?.text ?? ''}</p>{/key}
</div>

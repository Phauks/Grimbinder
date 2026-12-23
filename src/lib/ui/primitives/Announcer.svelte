<script lang="ts">
	import { announcement } from '#lib/ui/announce.svelte.ts';

	/**
	 * Reads out what `announce()` is given (announce.svelte.ts), once in the root layout.
	 * Marked with `aria-live` and not `role="status"`: a dialog hides the rest of the page from
	 * screen readers but leaves boxes marked with it, so news is heard over an open dialog, and
	 * a page's own status stays the only one on it.
	 */
</script>

<div class="visually-hidden" aria-live="polite" aria-atomic="true" data-testid="announcer">
	{#key announcement.current?.id}<p>{announcement.current?.text ?? ''}</p>{/key}
</div>

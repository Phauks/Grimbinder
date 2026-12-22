<script lang="ts">
	// The address people write to (Trevor, 2026-12-22: "Create generic email. Like support@ for the
	// contact email"), as a link that opens their email app.
	import { BRAND } from '#lib/core/brand.ts';
</script>

<a href={`mailto:${BRAND.supportEmail}`}>{BRAND.supportEmail}</a>

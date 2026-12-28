<script lang="ts">
	import { untrack } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import type { Naming } from './naming.ts';
	import MessagesPanel from './MessagesPanel.svelte';

	/** Asks for a name: a chat's own, or one of a group's channels'. */
	interface Props {
		open: boolean;
		wide: boolean;
		naming: Naming;
		busy: boolean;
		/** Runs it, and says so when it is refused, such as for a name that is taken. */
		run: (task: () => Promise<void>) => Promise<void>;
		/** Named, or not after all: back to the details it was opened from. */
		onClose: () => void;
	}
	let { open = $bindable(), wide, naming, busy, run, onClose }: Props = $props();

	let name = $state('');
	// Only as it opens: the chat changing meanwhile, as with a new message, leaves what is typed.
	$effect(() => {
		if (open) name = untrack(() => naming.name);
	});
	function close(): void {
		open = false;
		onClose();
	}
</script>

<MessagesPanel bind:open {wide} title={naming.title}>
	<form
		class="form"
		onsubmit={(event) => {
			event.preventDefault();
			void run(async () => {
				await naming.save(name);
				close();
			});
		}}
	>
		<TextField label={naming.label} bind:value={name} maxlength={naming.most} />
		<ModalActions
			confirmLabel={naming.adds ? t('messages.add.confirm') : undefined}
			disabled={busy || (!naming.optional && !name.trim())}
			onCancel={close}
			submit
		/>
	</form>
</MessagesPanel>

<style>
	.form {
		display: grid;
		gap: var(--space-3);
	}
</style>

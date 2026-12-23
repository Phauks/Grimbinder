/** A picture held on this device as an address to draw, let go when it changes or is done with. */
export function objectUrl(picture: () => Blob | undefined): { readonly current?: string } {
	let url = $state<string>();
	$effect(() => {
		const blob = picture();
		const made = blob && URL.createObjectURL(blob);
		url = made;
		return () => {
			if (made) URL.revokeObjectURL(made);
		};
	});
	return {
		get current() {
			return url;
		}
	};
}

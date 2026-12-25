/** The files the picture checker is deployed with, as `rules` in wrangler.pictures.jsonc read them. */
declare module '*.bin' {
	const bytes: ArrayBuffer;
	export default bytes;
}
declare module '*.jpg' {
	const bytes: ArrayBuffer;
	export default bytes;
}
declare module '*.webp' {
	const bytes: ArrayBuffer;
	export default bytes;
}

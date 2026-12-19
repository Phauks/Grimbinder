/** A `.wasm` import is its compiled module (Wrangler's CompiledWasm rule). */
declare module '*.wasm' {
	const module: WebAssembly.Module;
	export default module;
}

(() => {
	if (window !== window.top) return;
	const app = Object.freeze(__SYSTEM__);
	Object.defineProperty(window, 'saloonApp', { value: app });
	if (location.origin !== app.site || !app.can.includes('call')) return;

	// Which of the page's microphones and cameras are on, so a call goes on behind other apps.
	// Only the page itself knows, and the site needs no change for it.
	const live = new Set();
	const say = () => {
		const on = (kind) => [...live].some((track) => track.kind === kind);
		window.__TAURI_INTERNALS__
			.invoke('plugin:saloon|call', { voice: on('audio'), camera: on('video') })
			.catch((e) => console.warn('The app could not hear about the call', e));
	};
	const watch = (track) => {
		live.add(track);
		const stop = track.stop.bind(track);
		const clone = track.clone.bind(track);
		const gone = () => {
			if (live.delete(track)) say();
		};
		track.stop = () => {
			stop();
			gone();
		};
		track.clone = () => {
			const copy = clone();
			watch(copy);
			return copy;
		};
		track.addEventListener('ended', gone);
	};
	// A page that loads again has none on, whatever the last one said.
	say();
	const media = navigator.mediaDevices;
	if (!media) return;
	const ask = media.getUserMedia.bind(media);
	media.getUserMedia = async (wish) => {
		const stream = await ask(wish);
		stream.getTracks().forEach(watch);
		say();
		return stream;
	};
})();

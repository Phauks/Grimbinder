// What the web engine here can do for a call, said in the program's output (`--features probe`).
if (window === window.top && location.origin === window.saloonApp?.site)
	addEventListener('load', async () => {
		await new Promise((done) => setTimeout(done, 8000));
		const said = {
			system: window.saloonApp.system,
			agent: navigator.userAgent,
			title: document.title,
			page: location.pathname + location.hash,
			can: window.saloonApp.can
		};
		said.buttons = document.querySelectorAll('button, a').length;
		said.peer = 'RTCPeerConnection' in window;
		said.lock = 'RTCRtpScriptTransform' in window;
		said.vp9 = !!window.RTCRtpReceiver?.getCapabilities('video')?.codecs.some(
			(c) => c.mimeType === 'video/VP9'
		);
		said.screen = !!navigator.mediaDevices?.getDisplayMedia;
		said.worker =
			'serviceWorker' in navigator && !!(await navigator.serviceWorker.getRegistration());
		said.push = 'PushManager' in window;
		// Notifications, with a key the workflow made and pushes with (push-probe.ts).
		// Google's services know nothing of an emulator that has only just started, so ask for a while.
		for (let ask = 1; said.can.includes('push') && ask <= 12; ask++) {
			said.news = await Promise.race([
				window.__TAURI_INTERNALS__.invoke('plugin:saloon|push_on', { key: '__PUSH_KEY__' }),
				new Promise((_, late) => setTimeout(() => late(new Error('no answer')), 30_000))
			]).catch((e) => ({ failed: e?.message ?? String(e) }));
			said.asked = ask;
			if (said.news.address) break;
			await new Promise((done) => setTimeout(done, 10_000));
		}
		if (window.saloonApp.can.includes('carry')) {
			// No such room, so the call engine should start, ask our site and hear no.
			const from = Date.now();
			const reached = await window.__TAURI_INTERNALS__
				.invoke('plugin:saloon|carry_start', { code: '000000', key: 'probe' })
				.catch(String);
			said.carry = reached === false && Date.now() - from < 10_000 ? 'answered' : `${reached}`;
		}
		console.info('probe', JSON.stringify(said));
		// GitHub's Android emulator has no real ones, and closed when this first opened them.
		const kinds = said.system === 'android' ? [] : ['audio', 'video'];
		for (const kind of kinds)
			said[kind] = await Promise.race([
				navigator.mediaDevices?.getUserMedia({ [kind]: true }) ?? Promise.reject(new Error('none')),
				new Promise((_, late) => setTimeout(() => late(new Error('no answer')), 10_000))
			]).then(
				(stream) => stream.getTracks()[0].label || 'yes',
				(e) => (e.name === 'Error' ? e.message : e.name)
			);
		location.href = `saloon-probe://said/${encodeURIComponent(JSON.stringify(said))}`;
		// Time for the workflow's picture. Then the window closes, and news should still come.
		if (said.can.includes('push') && ['windows', 'macos'].includes(said.system))
			setTimeout(() => window.__TAURI_INTERNALS__.invoke('plugin:saloon|close_app'), 20_000);
	});

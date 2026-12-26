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
		for (const kind of ['audio', 'video'])
			said[kind] = await (
				navigator.mediaDevices?.getUserMedia({ [kind]: true }) ?? Promise.reject(new Error('none'))
			).then(
				(stream) => stream.getTracks()[0].label || 'yes',
				(e) => e.name
			);
		location.href = `saloon-probe://said/${encodeURIComponent(JSON.stringify(said))}`;
	});

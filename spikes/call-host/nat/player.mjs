// Real Chromium on one player's network: joins a call at each host, with and without a relay.
import { chromium } from 'playwright';
const [, , name, ...hosts] = process.argv;
(async () => {
	const at = 'http://203.0.113.1:9000';
	const b = await chromium.launch({
		executablePath: '/opt/pw-browsers/chromium',
		args: [
			'--no-proxy-server',
			'--use-fake-device-for-media-stream',
			'--use-fake-ui-for-media-stream',
			`--unsafely-treat-insecure-origin-as-secure=${at}`
		]
	});
	const run = async (host, relay) => {
		const page = await b.newPage();
		await page.goto(at);
		const r = await page
			.evaluate(
				async ({ host, relay }) => {
					const call = (m, p, body) =>
						fetch(`/apps/${host}${p}`, { method: m, body: JSON.stringify(body ?? {}) }).then((r) =>
							r.json()
						);
					const ice = [{ urls: 'stun:203.0.113.1:3478' }];
					if (relay)
						ice.push({
							urls: ['turn:203.0.113.1:3478?transport=udp', 'turn:203.0.113.1:3478?transport=tcp'],
							username: 'u',
							credential: 'p'
						});
					const pc = new RTCPeerConnection({ iceServers: ice, bundlePolicy: 'max-bundle' });
					const s = await navigator.mediaDevices.getUserMedia({
						audio: true,
						video: { width: 320, height: 240 }
					});
					const ts = s.getTracks().map((t) => pc.addTransceiver(t, { direction: 'sendonly' }));
					await pc.setLocalDescription();
					await new Promise((done) => {
						pc.onicegatheringstatechange = () => pc.iceGatheringState === 'complete' && done();
						setTimeout(done, 3000);
					});
					const { sessionId } = await call('POST', '/sessions/new');
					const start = performance.now();
					const a = await call('POST', `/sessions/${sessionId}/tracks/new`, {
						sessionDescription: { type: 'offer', sdp: pc.localDescription.sdp },
						tracks: ts.map((t) => ({
							location: 'local',
							mid: t.mid,
							trackName: t.sender.track.kind
						}))
					});
					await pc.setRemoteDescription(a.sessionDescription);
					while (pc.connectionState !== 'connected') {
						if (performance.now() - start > 14000 || pc.connectionState === 'failed')
							return (
								'no connection; offered: ' +
								[...new Set(pc.localDescription.sdp.match(/typ \w+/g))].join(' ')
							);
						await new Promise((r) => setTimeout(r, 30));
					}
					const took = performance.now() - start;
					// Its own picture back through the program: media flows both ways.
					const p = await call('POST', `/sessions/${sessionId}/tracks/new`, {
						tracks: [{ location: 'remote', sessionId, trackName: 'video' }]
					});
					await pc.setRemoteDescription(p.sessionDescription);
					await pc.setLocalDescription();
					await call('PUT', `/sessions/${sessionId}/renegotiate`, {
						sessionDescription: { type: 'answer', sdp: pc.localDescription.sdp }
					});
					await new Promise((r) => setTimeout(r, 2500));
					const st = [...(await pc.getStats()).values()];
					const pair = st.find(
						(x) => x.type === 'candidate-pair' && x.nominated && x.state === 'succeeded'
					);
					const mine = st.find((x) => x.id === pair?.localCandidateId);
					const frames = st
						.filter((x) => x.type === 'inbound-rtp' && x.kind === 'video')
						.reduce((n, x) => n + (x.framesDecoded ?? 0), 0);
					return `${mine?.candidateType === 'relay' ? 'RELAY/' + mine.relayProtocol : 'direct'} ${(took / 1000).toFixed(1)}s frames=${frames}`;
				},
				{ host, relay }
			)
			.catch((e) => 'error ' + e.message.split('\n')[0]);
		await page.close();
		console.log(
			`${name.padEnd(14)} -> ${host}  ${relay ? 'relay allowed' : 'no relay     '}  ${r}`
		);
	};
	await Promise.all(hosts.flatMap((h) => [run(h, false), run(h, true)]));
	await b.close();
})();

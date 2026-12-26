/**
 * Says when to draw the next blurred picture. A worker's timer keeps its pace while the tab is
 * behind another one, where the page's own slows to once a second and the picture would stall.
 */
self.onmessage = ({ data }: MessageEvent<number>) => {
	setInterval(() => self.postMessage(null), data);
};

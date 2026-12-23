registerProcessor(
	'own-captions',
	class extends AudioWorkletProcessor {
		constructor() {
			super();
			this.b = new Float32Array(960);
			this.n = 0;
		}
		process([[c]]) {
			if (c)
				for (const x of c) {
					this.b[this.n++] = x;
					if (this.n === 960) {
						this.port.postMessage(this.b.slice());
						this.n = 0;
					}
				}
			return true;
		}
	}
);

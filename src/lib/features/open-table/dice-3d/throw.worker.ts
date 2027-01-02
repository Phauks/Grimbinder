/** Works out throws of dice beside the page, which goes on being drawn meanwhile (throw-aside.ts). */
import { answerThrow, type ThrowAsk } from '#lib/core/open-table/dice-3d/table-throw.ts';

self.onmessage = ({ data }: MessageEvent<{ ask: ThrowAsk; id: number }>) =>
	self.postMessage({ id: data.id, flights: answerThrow(data.ask) });

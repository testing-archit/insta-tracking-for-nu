// Hands over the microphone's sound exactly as it arrives, with the time it arrived, so a voice can be lined up with a track.
registerProcessor('voice-capture', class extends AudioWorkletProcessor {
  constructor() { super(); this.on = true; this.port.onmessage = () => { this.on = false; }; }
  process(inputs) { const x = inputs[0][0]; if (x) this.port.postMessage({ at: currentFrame, x: x.slice() }); return this.on; }
});

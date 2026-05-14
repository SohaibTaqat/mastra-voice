class PCMCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super()
    this._buffer = []
    this._bufferSize = 0
    this._target = 2400
  }

  process(inputs) {
    const input = inputs[0]
    if (!input || input.length === 0) return true
    const channel = input[0]
    if (!channel) return true

    this._buffer.push(new Float32Array(channel))
    this._bufferSize += channel.length

    while (this._bufferSize >= this._target) {
      const out = new Float32Array(this._target)
      let written = 0
      while (written < this._target && this._buffer.length > 0) {
        const chunk = this._buffer[0]
        const remaining = this._target - written
        if (chunk.length <= remaining) {
          out.set(chunk, written)
          written += chunk.length
          this._buffer.shift()
        } else {
          out.set(chunk.subarray(0, remaining), written)
          this._buffer[0] = chunk.subarray(remaining)
          written += remaining
        }
      }
      this._bufferSize -= this._target
      this.port.postMessage(out, [out.buffer])
    }
    return true
  }
}

registerProcessor('pcm-capture', PCMCaptureProcessor)

export type CaptureOptions = {
  sampleRate: number
  onChunk: (pcm16: Int16Array) => void
}

export class PCMCapture {
  private stream: MediaStream | null = null
  private ctx: AudioContext | null = null
  private node: AudioWorkletNode | null = null
  private source: MediaStreamAudioSourceNode | null = null

  async start(opts: CaptureOptions) {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
    })

    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    this.ctx = new Ctx({ sampleRate: opts.sampleRate })

    await this.ctx.audioWorklet.addModule('/pcm-worklet.js')

    this.source = this.ctx.createMediaStreamSource(this.stream)
    this.node = new AudioWorkletNode(this.ctx, 'pcm-capture', {
      numberOfInputs: 1,
      numberOfOutputs: 0,
      channelCount: 1,
    })

    const targetRate = opts.sampleRate
    const ctxRate = this.ctx.sampleRate

    this.node.port.onmessage = (e: MessageEvent<Float32Array>) => {
      const float = e.data
      const resampled = ctxRate === targetRate ? float : linearResample(float, ctxRate, targetRate)
      const pcm16 = floatToPCM16(resampled)
      opts.onChunk(pcm16)
    }

    this.source.connect(this.node)
  }

  async stop() {
    try {
      this.node?.disconnect()
      this.source?.disconnect()
      this.stream?.getTracks().forEach((t) => t.stop())
      await this.ctx?.close()
    } catch {
      // ignore
    }
    this.node = null
    this.source = null
    this.stream = null
    this.ctx = null
  }
}

function floatToPCM16(input: Float32Array): Int16Array {
  const out = new Int16Array(input.length)
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i] ?? 0))
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff
  }
  return out
}

function linearResample(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate) return input
  const ratio = fromRate / toRate
  const outLength = Math.floor(input.length / ratio)
  const out = new Float32Array(outLength)
  for (let i = 0; i < outLength; i++) {
    const idx = i * ratio
    const lo = Math.floor(idx)
    const hi = Math.min(lo + 1, input.length - 1)
    const t = idx - lo
    out[i] = (input[lo] ?? 0) * (1 - t) + (input[hi] ?? 0) * t
  }
  return out
}

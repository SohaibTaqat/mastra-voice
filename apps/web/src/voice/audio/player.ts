export class PCMPlayer {
  private ctx: AudioContext
  private nextStartTime = 0
  private sampleRate: number
  private gain: GainNode

  constructor(sampleRate = 24000) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    this.ctx = new Ctx({ sampleRate })
    this.sampleRate = sampleRate
    this.gain = this.ctx.createGain()
    this.gain.connect(this.ctx.destination)
  }

  async resume() {
    if (this.ctx.state === 'suspended') await this.ctx.resume()
  }

  push(int16: Int16Array) {
    if (int16.length === 0) return
    const float = new Float32Array(int16.length)
    for (let i = 0; i < int16.length; i++) float[i] = (int16[i] ?? 0) / 0x8000
    const buf = this.ctx.createBuffer(1, float.length, this.sampleRate)
    buf.copyToChannel(float, 0)
    const src = this.ctx.createBufferSource()
    src.buffer = buf
    src.connect(this.gain)
    const startAt = Math.max(this.ctx.currentTime + 0.02, this.nextStartTime)
    src.start(startAt)
    this.nextStartTime = startAt + buf.duration
  }

  reset() {
    this.nextStartTime = 0
  }

  async close() {
    try {
      await this.ctx.close()
    } catch {
      // ignore
    }
  }
}

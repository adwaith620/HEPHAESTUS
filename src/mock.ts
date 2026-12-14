import { Fault, type Adapter } from './contract.ts'

export const mock: Adapter = {
  key: 'mock',
  async discover(provider, signal) {
    signal.throwIfAborted()
    if (provider !== 'offline') throw new Fault('UNSUPPORTED_PROVIDER')
    return {
      models: [{ id: 'mock-v1', efforts: ['low', 'high'] }],
      cancellation: true,
      streaming: false,
      sessions: false,
    }
  },
  async execute({ configured, prompt, signal }) {
    signal.throwIfAborted()
    return {
      output: `Mock receipt for ${Buffer.byteLength(prompt)} UTF-8 bytes. No model invoked.`,
      reported: configured,
    }
  },
}

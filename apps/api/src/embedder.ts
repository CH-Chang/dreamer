import type { Embed } from '@dreamer/core'

const model = '@cf/baai/bge-m3'

export interface AiBinding {
  run(model: string, input: { text: string[]; truncate_inputs: boolean }): Promise<unknown>
}

export const createEmbedder =
  (ai: AiBinding): Embed =>
  async (texts) => {
    const { data } = (await ai.run(model, { text: texts, truncate_inputs: true })) as { data?: number[][] }
    if (data?.length !== texts.length) throw new Error('Workers AI returned no vectors')
    return data
  }

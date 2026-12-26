// One vector of 1024 numbers per text, in the same order.
export type Embed = (texts: string[]) => Promise<number[][]>

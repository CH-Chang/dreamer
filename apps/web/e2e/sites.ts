export const port = Number(process.env.E2E_PORT ?? 4310)
export const standalonePort = port + 1
export const origin = `http://127.0.0.1:${port}`
export const standaloneOrigin = `http://127.0.0.1:${standalonePort}`

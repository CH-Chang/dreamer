// Browsers accept passkeys for a name only, never for an IP address.
export const port = Number(process.env.E2E_PORT ?? 4310)
export const standalonePort = port + 1
export const origin = `http://localhost:${port}`
export const standaloneOrigin = `http://localhost:${standalonePort}`

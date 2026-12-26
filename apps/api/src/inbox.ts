interface ServerSocket {
  send(message: string): void
  close(code?: number, reason?: string): void
}

interface ObjectState {
  acceptWebSocket(socket: ServerSocket): void
  getWebSockets(): ServerSocket[]
  setWebSocketAutoResponse(pair: unknown): void
}

declare const WebSocketPair: new () => { 0: unknown; 1: ServerSocket }
declare const WebSocketRequestResponsePair: new (request: string, response: string) => unknown

const maxSockets = 10

// Holds the open pages of one person and stores nothing. Sleeps while they are idle.
export class Inbox {
  constructor(private readonly state: ObjectState) {
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  async fetch(request: Request): Promise<Response> {
    const sockets = this.state.getWebSockets()
    if (request.method === 'GET') {
      for (const socket of sockets.slice(0, 1 - maxSockets)) this.close(socket)
      const pair = new WebSocketPair()
      this.state.acceptWebSocket(pair[1])
      return new Response(null, { status: 101, webSocket: pair[0] } as ResponseInit)
    }
    if (request.method === 'DELETE') sockets.forEach((socket) => this.close(socket))
    else {
      const signal = await request.text()
      for (const socket of sockets) this.send(socket, signal)
    }
    return new Response(null, { status: 204 })
  }

  webSocketMessage() {}

  webSocketClose(socket: ServerSocket) {
    this.close(socket)
  }

  private send(socket: ServerSocket, message: string) {
    try {
      socket.send(message)
    } catch {
      this.close(socket)
    }
  }

  private close(socket: ServerSocket) {
    try {
      socket.close(1000)
    } catch {
      return
    }
  }
}

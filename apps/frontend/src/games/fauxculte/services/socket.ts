import { io, Socket } from "socket.io-client";

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io(`http://${window.location.hostname}:3000/fauxculte`, { autoConnect: false });
  }
  return socket;
}

export function connect(): void {
  getSocket().connect();
}

export function disconnect(): void {
  socket?.disconnect();
  socket = null;
}

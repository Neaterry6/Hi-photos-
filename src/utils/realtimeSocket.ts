type RealtimeHandler = (data: any) => void;

class HiPhotosRealtimeSocket {
  private socket: WebSocket | null = null;
  private handlers = new Map<string, Set<RealtimeHandler>>();
  private queuedEvents: { event: string; data?: any }[] = [];
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;

  connect() {
    if (typeof window === "undefined") return;
    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) return;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    try {
      this.socket = new WebSocket(`${protocol}//${window.location.host}/realtime`);
    } catch (err) {
      console.warn("Realtime socket unavailable; continuing without live updates:", err);
      this.socket = null;
      return;
    }

    this.socket.onopen = () => {
      this.reconnectAttempts = 0;
      const queued = [...this.queuedEvents];
      this.queuedEvents = [];
      queued.forEach(({ event, data }) => this.emit(event, data));
      this.notify("socket:connected", {});
    };

    this.socket.onmessage = (message) => {
      try {
        const parsed = JSON.parse(message.data);
        if (parsed?.event) this.notify(parsed.event, parsed.data);
      } catch (err) {
        console.warn("Realtime message could not be parsed:", err);
      }
    };

    this.socket.onclose = () => {
      this.notify("socket:disconnected", {});
      this.scheduleReconnect();
    };

    this.socket.onerror = () => {
      this.socket?.close();
    };
  }

  emit(event: string, data?: any) {
    this.connect();
    const payload = { event, data };
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(payload));
    } else {
      this.queuedEvents.push(payload);
    }
  }

  on(event: string, handler: RealtimeHandler) {
    const handlers = this.handlers.get(event) || new Set<RealtimeHandler>();
    handlers.add(handler);
    this.handlers.set(event, handlers);
    this.connect();
    return () => this.off(event, handler);
  }

  off(event: string, handler: RealtimeHandler) {
    const handlers = this.handlers.get(event);
    if (!handlers) return;
    handlers.delete(handler);
    if (handlers.size === 0) this.handlers.delete(event);
  }

  private notify(event: string, data: any) {
    this.handlers.get(event)?.forEach((handler) => handler(data));
  }

  private scheduleReconnect() {
    if (this.reconnectTimer !== null) return;
    const delay = Math.min(10000, 600 + this.reconnectAttempts * 800);
    this.reconnectAttempts += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }
}

export const realtimeSocket = new HiPhotosRealtimeSocket();

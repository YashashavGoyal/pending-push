import { io, Socket } from 'socket.io-client';

export interface AckEnvelope<T = any> {
  status: 'success' | 'error';
  code?: string;
  message?: string;
  data?: T;
  timestamp: string;
}

export type EventTargetType = 'room' | 'user' | 'socket' | 'application';

export const CONNECTION_TYPE = {
  SERVER: 'server',
  CLIENT: 'client',
} as const;

export type ConnectionType = (typeof CONNECTION_TYPE)[keyof typeof CONNECTION_TYPE];

export interface OmniSocketBaseOptions {
  url: string;
  autoHeartbeat?: boolean;
  heartbeatIntervalMs?: number;
  transports?: string[];
}

export interface OmniSocketServerOptions extends OmniSocketBaseOptions {
  type: typeof CONNECTION_TYPE.SERVER;
  applicationId: string;
  apiKey: string;
  userId: string;
}

export interface OmniSocketClientTokenOptions extends OmniSocketBaseOptions {
  type: typeof CONNECTION_TYPE.CLIENT;
  token?: string;
  tokenProvider?: () => Promise<string> | string;
  userId?: string;
  applicationId?: string;
}

export type OmniSocketClientOptions = OmniSocketServerOptions | OmniSocketClientTokenOptions;

export interface PresenceUser {
  userId: string;
  applicationId: string;
  status: string;
  customStatusMessage?: string;
  activeSocketsCount: number;
  lastSeenAt: string;
}

export class OmniSocketClient {
  private socket: Socket | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private currentToken: string | null = null;
  private shutdownListeners = new WeakMap<(message: string) => void, (payload: { message: string }) => void>();
  private readonly ACK_TIMEOUT_MS = 10000;

  constructor(private options: OmniSocketClientOptions) {
    if ('token' in options && options.token) {
      this.currentToken = options.token;
    }
  }

  /**
   * Helper to resolve the active application ID.
   */
  public getApplicationId(): string {
    if ('applicationId' in this.options && this.options.applicationId) {
      return this.options.applicationId;
    }
    const token = this.currentToken || ('token' in this.options ? this.options.token : undefined);
    if (token) {
      try {
        const parts = token.split('.');
        if (parts.length === 3) {
          const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
          const payloadJson =
            typeof atob === 'function'
              ? atob(base64)
              : typeof (globalThis as any).Buffer !== 'undefined'
              ? (globalThis as any).Buffer.from(base64, 'base64').toString('utf8')
              : '';

          if (payloadJson) {
            const payload = JSON.parse(payloadJson);
            if (payload?.appId) return payload.appId;
          }
        }
      } catch {}
    }
    return '';
  }

  /**
   * Connect to the OmniSocket real-time engine with auth credentials (server key or client token).
   */
  public async connect(): Promise<void> {
    const isClientMode = this.options.type === CONNECTION_TYPE.CLIENT;

    const resolveAuthPayload = async (): Promise<Record<string, any>> => {
      if (isClientMode) {
        const clientOpts = this.options as OmniSocketClientTokenOptions;
        let token = clientOpts.token;
        if (clientOpts.tokenProvider) {
          token = await clientOpts.tokenProvider();
        }
        if (token) {
          this.currentToken = token;
        }
        return {
          type: CONNECTION_TYPE.CLIENT,
          token,
          ...(clientOpts.userId ? { userId: clientOpts.userId } : {}),
        };
      } else {
        const serverOpts = this.options as OmniSocketServerOptions;
        return {
          type: CONNECTION_TYPE.SERVER,
          applicationId: serverOpts.applicationId,
          apiKey: serverOpts.apiKey,
          ...(serverOpts.userId ? { userId: serverOpts.userId } : {}),
        };
      }
    };

    await resolveAuthPayload();

    if (this.socket) {
      this.disconnect();
    }

    return new Promise((resolve, reject) => {
      const socket = io(this.options.url, {
        transports: this.options.transports || ['websocket'],
        auth: (cb) => {
          resolveAuthPayload()
            .then((payload) => cb(payload))
            .catch(() => cb({}));
        },
      });
      this.socket = socket;

      const onConnect = () => {
        socket.off('connect_error', onConnectError);
        if (this.options.autoHeartbeat !== false) {
          this.startHeartbeatTimer();
        }
        resolve();
      };

      const onConnectError = (err: Error) => {
        socket.off('connect', onConnect);
        reject(err);
      };

      socket.once('connect', onConnect);
      socket.once('connect_error', onConnectError);
    });
  }

  private emitWithAck(event: string, ...args: unknown[]): Promise<AckEnvelope> {
    return new Promise((resolve, reject) => {
      if (!this.socket || !this.isConnected()) {
        return reject(new Error('OmniSocketClient is not connected'));
      }

      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error(`OmniSocket ack timeout for event '${event}'`));
        }
      }, this.ACK_TIMEOUT_MS);

      this.socket.emit(event, ...args, (response: AckEnvelope) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (response && response.status === 'error') {
          reject(new Error(response.message || `Failed to emit '${event}'`));
        } else {
          resolve(response);
        }
      });
    });
  }

  /**
   * Get underlying Socket.IO instance
   */
  public getSocket(): Socket | null {
    return this.socket;
  }

  /**
   * Check connection status
   */
  public isConnected(): boolean {
    return this.socket?.connected ?? false;
  }

  /**
   * Join a room within your application space
   */
  public joinRoom(roomId: string): Promise<AckEnvelope> {
    return this.emitWithAck('room:join', { roomId });
  }

  /**
   * Leave a room
   */
  public leaveRoom(roomId: string): Promise<AckEnvelope> {
    return this.emitWithAck('room:leave', { roomId });
  }

  /**
   * Broadcast an event to members in a room
   */
  public broadcastToRoom(roomId: string, event: string, data: any, includeSelf = false): Promise<AckEnvelope> {
    return this.emitWithAck('room:broadcast', { roomId, event, data, includeSelf });
  }

  /**
   * Emit a generic custom event routed by target (room, user, socket, or application)
   */
  public emitCustomEvent(
    targetType: EventTargetType,
    targetId: string,
    eventName: string,
    payload: any,
    includeSelf = false
  ): Promise<AckEnvelope> {
    return this.emitWithAck('event:emit', { targetType, targetId, eventName, payload, includeSelf });
  }

  /**
   * Direct helper to emit a custom event to a specific user
   */
  public emitToUser(targetUserId: string, eventName: string, payload: any): Promise<AckEnvelope> {
    return this.emitCustomEvent('user', targetUserId, eventName, payload);
  }

  /**
   * Direct helper to emit a custom event to the entire application space
   */
  public emitToApp(eventName: string, payload: any, applicationId?: string): Promise<AckEnvelope> {
    const targetAppId = applicationId || this.getApplicationId();
    return this.emitCustomEvent('application', targetAppId, eventName, payload);
  }

  /**
   * Listen for events emitted to room, user, or app socket
   */
  public on<T = any>(event: string, callback: (data: T) => void): void {
    if (!this.socket) return;
    this.socket.on(event, callback);
  }

  /**
   * Remove listener for an event
   */
  public off(event: string, callback?: (...args: any[]) => void): void {
    if (!this.socket) return;
    if (event === 'server:shutdown' && callback && this.shutdownListeners.has(callback as (msg: string) => void)) {
      const wrapped = this.shutdownListeners.get(callback as (msg: string) => void);
      this.socket.off(event, wrapped);
      this.shutdownListeners.delete(callback as (msg: string) => void);
      return;
    }
    this.socket.off(event, callback);
  }

  /**
   * Update presence status (e.g. online, busy, away)
   */
  public updatePresence(roomId: string, status: string, customStatusMessage?: string): Promise<AckEnvelope> {
    return this.emitWithAck('presence:update', { roomId, status, customStatusMessage });
  }

  /**
   * Listen for room presence updates
   */
  public onPresenceChange(callback: (presence: PresenceUser) => void): void {
    this.on('presence:changed', callback);
  }

  /**
   * Send presence ping heartbeat
   */
  public ping(): Promise<AckEnvelope> {
    return this.emitWithAck('presence:ping');
  }

  /**
   * Listen for graceful server shutdown notice
   */
  public onShutdown(callback: (message: string) => void): void {
    if (!this.socket) return;
    const wrapped = (payload: { message: string }) => {
      callback(payload?.message || '');
    };
    this.shutdownListeners.set(callback, wrapped);
    this.socket.on('server:shutdown', wrapped);
  }

  /**
   * Disconnect socket and stop background timers
   */
  public disconnect(): void {
    this.stopHeartbeatTimer();
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  private startHeartbeatTimer(): void {
    this.stopHeartbeatTimer();
    const interval = this.options.heartbeatIntervalMs || 30000;
    this.heartbeatTimer = setInterval(() => {
      if (this.isConnected()) {
        this.ping().catch(() => {});
      }
    }, interval);
  }

  private stopHeartbeatTimer(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }
}

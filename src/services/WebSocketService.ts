import { Server as SocketIOServer, Socket } from 'socket.io';
import { Server as HTTPServer } from 'http';
import { JWTUtils } from '../utils/jwt';
import { JWTPayload, UserRole } from '../types/auth';
import { logError, logInfo } from '../config/logger';
import { redis } from '../config/redis';

export interface SocketUser extends JWTPayload {
  socketId: string;
}

export interface TypingData {
  conversationId: string;
  userId: string;
  isTyping: boolean;
}

export interface MessageDeliveryStatus {
  messageId: string;
  status: 'sent' | 'delivered' | 'read';
  timestamp: Date;
}

export interface TicketUpdateData {
  ticketId: string;
  status?: string;
  priority?: string;
  assignedTeam?: string | undefined;
  updatedBy: string;
  timestamp: Date;
}

export class WebSocketService {
  private io: SocketIOServer;
  private connectedUsers: Map<string, SocketUser> = new Map();
  private userSockets: Map<string, Set<string>> = new Map(); // userId -> Set of socketIds

  constructor(httpServer: HTTPServer) {
    this.io = new SocketIOServer(httpServer, {
      cors: {
        origin: process.env['NODE_ENV'] === 'development' ? true : ['https://powergrid.com'],
        credentials: true,
      },
      transports: ['websocket', 'polling'],
    });

    this.setupMiddleware();
    this.setupEventHandlers();
  }

  private setupMiddleware(): void {
    // Authentication middleware for Socket.io
    this.io.use(async (socket, next) => {
      try {
        const token = socket.handshake.auth['token'] || socket.handshake.headers.authorization?.replace('Bearer ', '');
        
        if (!token) {
          return next(new Error('Authentication token required'));
        }

        const payload = JWTUtils.verifyAccessToken(token);
        
        // Store user info in socket
        socket.data.user = payload;
        
        logInfo('WebSocket user authenticated', {
          user_id: payload.user_id,
          email: payload.email,
          role: payload.role,
          socket_id: socket.id,
        });

        next();
      } catch (error) {
        logError(error as Error, {
          context: 'WebSocket authentication',
          socket_id: socket.id,
        });
        next(new Error('Invalid authentication token'));
      }
    });
  }

  private setupEventHandlers(): void {
    this.io.on('connection', (socket: Socket) => {
      this.handleConnection(socket);
    });
  }

  private handleConnection(socket: Socket): void {
    const user: JWTPayload = socket.data.user;
    const socketUser: SocketUser = { ...user, socketId: socket.id };

    // Store connected user
    this.connectedUsers.set(socket.id, socketUser);
    
    // Track user sockets
    if (!this.userSockets.has(user.user_id)) {
      this.userSockets.set(user.user_id, new Set());
    }
    this.userSockets.get(user.user_id)!.add(socket.id);

    logInfo('WebSocket connection established', {
      user_id: user.user_id,
      socket_id: socket.id,
      total_connections: this.connectedUsers.size,
    });

    // Join user-specific room
    socket.join(`user:${user.user_id}`);
    
    // Join team room if user has a team
    if (user.team_id) {
      socket.join(`team:${user.team_id}`);
    }

    // Join role-based rooms
    socket.join(`role:${user.role}`);

    // Set up event handlers for this socket
    this.setupSocketEventHandlers(socket);

    // Handle disconnection
    socket.on('disconnect', () => {
      this.handleDisconnection(socket);
    });

    // Send connection confirmation
    socket.emit('connected', {
      message: 'Connected to POWERGRID Ticketing System',
      userId: user.user_id,
      timestamp: new Date().toISOString(),
    });
  }

  private setupSocketEventHandlers(socket: Socket): void {
    const user: JWTPayload = socket.data.user;

    // Chat typing indicators
    socket.on('typing:start', (data: { conversationId: string }) => {
      this.handleTypingStart(socket, data);
    });

    socket.on('typing:stop', (data: { conversationId: string }) => {
      this.handleTypingStop(socket, data);
    });

    // Message delivery confirmations
    socket.on('message:delivered', (data: { messageId: string }) => {
      this.handleMessageDelivered(socket, data);
    });

    socket.on('message:read', (data: { messageId: string }) => {
      this.handleMessageRead(socket, data);
    });

    // Join/leave conversation rooms
    socket.on('conversation:join', (data: { conversationId: string }) => {
      socket.join(`conversation:${data.conversationId}`);
      logInfo('User joined conversation room', {
        user_id: user.user_id,
        conversation_id: data.conversationId,
        socket_id: socket.id,
      });
    });

    socket.on('conversation:leave', (data: { conversationId: string }) => {
      socket.leave(`conversation:${data.conversationId}`);
      logInfo('User left conversation room', {
        user_id: user.user_id,
        conversation_id: data.conversationId,
        socket_id: socket.id,
      });
    });

    // Ticket room management
    socket.on('ticket:subscribe', (data: { ticketId: string }) => {
      // Only allow users to subscribe to tickets they have access to
      if (this.canAccessTicket(user, data.ticketId)) {
        socket.join(`ticket:${data.ticketId}`);
        logInfo('User subscribed to ticket updates', {
          user_id: user.user_id,
          ticket_id: data.ticketId,
          socket_id: socket.id,
        });
      } else {
        socket.emit('error', {
          message: 'Access denied to ticket',
          ticketId: data.ticketId,
        });
      }
    });

    socket.on('ticket:unsubscribe', (data: { ticketId: string }) => {
      socket.leave(`ticket:${data.ticketId}`);
      logInfo('User unsubscribed from ticket updates', {
        user_id: user.user_id,
        ticket_id: data.ticketId,
        socket_id: socket.id,
      });
    });
  }

  private handleTypingStart(socket: Socket, data: { conversationId: string }): void {
    const user: JWTPayload = socket.data.user;
    
    const typingData: TypingData = {
      conversationId: data.conversationId,
      userId: user.user_id,
      isTyping: true,
    };

    // Broadcast to other users in the conversation
    socket.to(`conversation:${data.conversationId}`).emit('typing:update', typingData);
    
    // Store typing status in Redis with TTL
    this.storeTypingStatus(data.conversationId, user.user_id, true);
  }

  private handleTypingStop(socket: Socket, data: { conversationId: string }): void {
    const user: JWTPayload = socket.data.user;
    
    const typingData: TypingData = {
      conversationId: data.conversationId,
      userId: user.user_id,
      isTyping: false,
    };

    // Broadcast to other users in the conversation
    socket.to(`conversation:${data.conversationId}`).emit('typing:update', typingData);
    
    // Remove typing status from Redis
    this.storeTypingStatus(data.conversationId, user.user_id, false);
  }

  private handleMessageDelivered(socket: Socket, data: { messageId: string }): void {
    const user: JWTPayload = socket.data.user;
    
    const deliveryStatus: MessageDeliveryStatus = {
      messageId: data.messageId,
      status: 'delivered',
      timestamp: new Date(),
    };

    // Store delivery status
    this.storeMessageDeliveryStatus(data.messageId, user.user_id, 'delivered');
    
    // Notify message sender
    this.io.emit('message:status', deliveryStatus);
  }

  private handleMessageRead(socket: Socket, data: { messageId: string }): void {
    const user: JWTPayload = socket.data.user;
    
    const deliveryStatus: MessageDeliveryStatus = {
      messageId: data.messageId,
      status: 'read',
      timestamp: new Date(),
    };

    // Store read status
    this.storeMessageDeliveryStatus(data.messageId, user.user_id, 'read');
    
    // Notify message sender
    this.io.emit('message:status', deliveryStatus);
  }

  private handleDisconnection(socket: Socket): void {
    const user = this.connectedUsers.get(socket.id);
    
    if (user) {
      // Remove from connected users
      this.connectedUsers.delete(socket.id);
      
      // Remove from user sockets tracking
      const userSocketSet = this.userSockets.get(user.user_id);
      if (userSocketSet) {
        userSocketSet.delete(socket.id);
        if (userSocketSet.size === 0) {
          this.userSockets.delete(user.user_id);
        }
      }

      logInfo('WebSocket connection closed', {
        user_id: user.user_id,
        socket_id: socket.id,
        total_connections: this.connectedUsers.size,
      });
    }
  }

  // Public methods for broadcasting updates

  /**
   * Broadcast ticket status update to relevant users
   */
  public broadcastTicketUpdate(ticketData: TicketUpdateData): void {
    // Broadcast to ticket subscribers
    this.io.to(`ticket:${ticketData.ticketId}`).emit('ticket:updated', ticketData);
    
    // Broadcast to assigned team
    if (ticketData.assignedTeam) {
      this.io.to(`team:${ticketData.assignedTeam}`).emit('ticket:updated', ticketData);
    }

    logInfo('Ticket update broadcasted', {
      ticket_id: ticketData.ticketId,
      updated_by: ticketData.updatedBy,
    });
  }

  /**
   * Send real-time message to specific user
   */
  public sendMessageToUser(userId: string, event: string, data: any): void {
    this.io.to(`user:${userId}`).emit(event, data);
  }

  /**
   * Send message to team members
   */
  public sendMessageToTeam(teamId: string, event: string, data: any): void {
    this.io.to(`team:${teamId}`).emit(event, data);
  }

  /**
   * Send message to users with specific role
   */
  public sendMessageToRole(role: UserRole, event: string, data: any): void {
    this.io.to(`role:${role}`).emit(event, data);
  }

  /**
   * Broadcast new chat message to conversation participants
   */
  public broadcastChatMessage(conversationId: string, message: any): void {
    this.io.to(`conversation:${conversationId}`).emit('chat:message', message);
  }

  /**
   * Get connected users count
   */
  public getConnectedUsersCount(): number {
    return this.connectedUsers.size;
  }

  /**
   * Get connected users for a specific user ID
   */
  public getUserConnections(userId: string): string[] {
    const socketSet = this.userSockets.get(userId);
    return socketSet ? Array.from(socketSet) : [];
  }

  /**
   * Check if user is online
   */
  public isUserOnline(userId: string): boolean {
    return this.userSockets.has(userId);
  }

  // Private helper methods

  private canAccessTicket(user: JWTPayload, _ticketId: string): boolean {
    // Admins and IT managers can access all tickets
    if (user.role === UserRole.ADMIN || user.role === UserRole.IT_MANAGER) {
      return true;
    }
    
    // For now, allow access - in production, this should check ticket ownership/team assignment
    // This would require a database query to check ticket access rights
    return true;
  }

  private async storeTypingStatus(conversationId: string, userId: string, isTyping: boolean): Promise<void> {
    try {
      const key = `typing:${conversationId}:${userId}`;
      
      if (isTyping) {
        await redis.set(key, 'true', 10); // 10 second TTL
      } else {
        await redis.del(key);
      }
    } catch (error) {
      logError(error as Error, {
        context: 'storeTypingStatus',
        conversation_id: conversationId,
        user_id: userId,
      });
    }
  }

  private async storeMessageDeliveryStatus(
    messageId: string, 
    userId: string, 
    status: 'delivered' | 'read'
  ): Promise<void> {
    try {
      const key = `message:${messageId}:${status}`;
      const data = {
        userId,
        timestamp: new Date().toISOString(),
      };
      
      await redis.set(key, JSON.stringify(data), 86400); // 24 hour TTL
    } catch (error) {
      logError(error as Error, {
        context: 'storeMessageDeliveryStatus',
        message_id: messageId,
        user_id: userId,
        status,
      });
    }
  }
}
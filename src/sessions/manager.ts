/**
 * Session management system for MCP transports
 * Provides unified session handling for HTTP and SSE
 */

import { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { EventEmitter } from 'events';
import { createLogger } from '../logger.js';
import { v4 as uuidv4 } from 'uuid';

const logger = createLogger({ namespace: 'session-manager' });

export interface SessionConfig {
  maxSessions?: number;
  sessionTimeout?: number;
  inactivityTimeout?: number;
  cleanupInterval?: number;
  enableMetrics?: boolean;
}

export interface SessionInfo {
  id: string;
  transport: Transport;
  transportType: 'stdio' | 'http' | 'sse';
  created: Date;
  lastActivity: Date;
  requestCount: number;
  metadata: Record<string, any>;
  state: 'active' | 'idle' | 'expired' | 'terminated';
}

export interface SessionMetrics {
  totalSessions: number;
  activeSessions: number;
  idleSessions: number;
  expiredSessions: number;
  totalRequests: number;
  averageSessionDuration: number;
  peakConcurrentSessions: number;
  sessionsCreatedToday: number;
  sessionsTerminatedToday: number;
}

export class SessionManager extends EventEmitter {
  private sessions: Map<string, SessionInfo>;
  private config: Required<SessionConfig>;
  private cleanupTimer?: NodeJS.Timeout;
  private metrics: SessionMetrics;
  private peakSessions: number = 0;
  private dailyStats: {
    created: number;
    terminated: number;
    date: string;
  };

  constructor(config?: SessionConfig) {
    super();
    this.sessions = new Map();
    this.config = {
      maxSessions: config?.maxSessions ?? 100,
      sessionTimeout: config?.sessionTimeout ?? 3600000, // 1 hour
      inactivityTimeout: config?.inactivityTimeout ?? 1800000, // 30 minutes
      cleanupInterval: config?.cleanupInterval ?? 60000, // 1 minute
      enableMetrics: config?.enableMetrics ?? true
    };
    
    this.metrics = this.initializeMetrics();
    this.dailyStats = {
      created: 0,
      terminated: 0,
      date: new Date().toISOString().split('T')[0]
    };
    
    this.startCleanupTimer();
    logger.info('SessionManager initialized', this.config);
  }

  private initializeMetrics(): SessionMetrics {
    return {
      totalSessions: 0,
      activeSessions: 0,
      idleSessions: 0,
      expiredSessions: 0,
      totalRequests: 0,
      averageSessionDuration: 0,
      peakConcurrentSessions: 0,
      sessionsCreatedToday: 0,
      sessionsTerminatedToday: 0
    };
  }

  createSession(
    transport: Transport,
    transportType: 'stdio' | 'http' | 'sse',
    metadata?: Record<string, any>
  ): SessionInfo {
    // Check session limit
    if (this.sessions.size >= this.config.maxSessions) {
      const error = new Error(`Maximum sessions (${this.config.maxSessions}) reached`);
      this.emit('error', error);
      throw error;
    }

    const sessionId = uuidv4();
    const session: SessionInfo = {
      id: sessionId,
      transport,
      transportType,
      created: new Date(),
      lastActivity: new Date(),
      requestCount: 0,
      metadata: metadata || {},
      state: 'active'
    };

    this.sessions.set(sessionId, session);
    this.updateDailyStats('created');
    this.updatePeakSessions();
    
    logger.info('Session created', {
      sessionId,
      transportType,
      totalSessions: this.sessions.size
    });

    this.emit('sessionCreated', session);
    return session;
  }

  getSession(sessionId: string): SessionInfo | undefined {
    return this.sessions.get(sessionId);
  }

  hasSession(sessionId: string): boolean {
    return this.sessions.has(sessionId);
  }

  updateActivity(sessionId: string, incrementRequests: boolean = true): void {
    const session = this.sessions.get(sessionId);
    
    if (!session) {
      logger.warn('Attempted to update non-existent session', { sessionId });
      return;
    }

    session.lastActivity = new Date();
    
    if (incrementRequests) {
      session.requestCount++;
    }

    if (session.state === 'idle') {
      session.state = 'active';
      this.emit('sessionReactivated', session);
    }

    logger.debug('Session activity updated', {
      sessionId,
      requestCount: session.requestCount
    });
  }

  async terminateSession(sessionId: string, reason?: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    
    if (!session) {
      logger.warn('Attempted to terminate non-existent session', { sessionId });
      return;
    }

    try {
      session.state = 'terminated';
      
      // Close transport if it has a close method
      if ('close' in session.transport && typeof session.transport.close === 'function') {
        await session.transport.close();
      }

      this.sessions.delete(sessionId);
      this.updateDailyStats('terminated');
      this.updateSessionDurationMetric(session);
      
      logger.info('Session terminated', {
        sessionId,
        reason,
        duration: Date.now() - session.created.getTime(),
        requestCount: session.requestCount
      });

      this.emit('sessionTerminated', session, reason);
    } catch (error) {
      logger.error('Error terminating session', { sessionId, error });
      throw error;
    }
  }

  async terminateAllSessions(reason?: string): Promise<void> {
    logger.info('Terminating all sessions', { 
      count: this.sessions.size,
      reason
    });

    const terminationPromises = Array.from(this.sessions.keys()).map(
      sessionId => this.terminateSession(sessionId, reason)
    );

    await Promise.allSettled(terminationPromises);
    logger.info('All sessions terminated');
  }

  private startCleanupTimer(): void {
    this.cleanupTimer = setInterval(() => {
      this.performCleanup();
    }, this.config.cleanupInterval);
  }

  private performCleanup(): void {
    const now = Date.now();
    const sessionsToTerminate: string[] = [];
    const sessionsToMarkIdle: string[] = [];

    for (const [sessionId, session] of this.sessions) {
      const sessionAge = now - session.created.getTime();
      const inactivityTime = now - session.lastActivity.getTime();

      // Check for session timeout
      if (sessionAge > this.config.sessionTimeout) {
        session.state = 'expired';
        sessionsToTerminate.push(sessionId);
        this.metrics.expiredSessions++;
        logger.info('Session expired due to timeout', { sessionId });
      }
      // Check for inactivity timeout
      else if (inactivityTime > this.config.inactivityTimeout) {
        if (session.state === 'active') {
          session.state = 'idle';
          sessionsToMarkIdle.push(sessionId);
          logger.debug('Session marked idle', { sessionId });
        }
      }
    }

    // Terminate expired sessions
    sessionsToTerminate.forEach(sessionId => {
      this.terminateSession(sessionId, 'expired').catch(error => {
        logger.error('Error during cleanup termination', { sessionId, error });
      });
    });

    // Emit idle events
    sessionsToMarkIdle.forEach(sessionId => {
      const session = this.sessions.get(sessionId);
      if (session) {
        this.emit('sessionIdle', session);
      }
    });
    
    // Update metrics
    this.updateMetrics();
    
    // Reset daily stats at midnight
    this.checkDailyReset();
  }

  private updateMetrics(): void {
    if (!this.config.enableMetrics) return;

    let activeSessions = 0;
    let idleSessions = 0;

    for (const session of this.sessions.values()) {
      if (session.state === 'active') activeSessions++;
      if (session.state === 'idle') idleSessions++;
    }

    this.metrics.activeSessions = activeSessions;
    this.metrics.idleSessions = idleSessions;
    this.metrics.totalSessions = this.sessions.size;
  }

  private updatePeakSessions(): void {
    const currentSessions = this.sessions.size;
    if (currentSessions > this.peakSessions) {
      this.peakSessions = currentSessions;
      this.metrics.peakConcurrentSessions = this.peakSessions;
    }
  }

  private updateSessionDurationMetric(session: SessionInfo): void {
    const duration = Date.now() - session.created.getTime();
    const currentAvg = this.metrics.averageSessionDuration;
    const totalTerminated = this.dailyStats.terminated;
    
    // Calculate running average
    if (totalTerminated > 0) {
      this.metrics.averageSessionDuration = 
        (currentAvg * (totalTerminated - 1) + duration) / totalTerminated;
    }
  }

  private updateDailyStats(action: 'created' | 'terminated'): void {
    this.checkDailyReset();
    
    if (action === 'created') {
      this.dailyStats.created++;
      this.metrics.sessionsCreatedToday = this.dailyStats.created;
    } else {
      this.dailyStats.terminated++;
      this.metrics.sessionsTerminatedToday = this.dailyStats.terminated;
    }
  }

  private checkDailyReset(): void {
    const today = new Date().toISOString().split('T')[0];
    if (today !== this.dailyStats.date) {
      this.dailyStats = {
        created: 0,
        terminated: 0,
        date: today
      };
      this.metrics.sessionsCreatedToday = 0;
      this.metrics.sessionsTerminatedToday = 0;
      logger.info('Daily stats reset', { date: today });
    }
  }

  getMetrics(): SessionMetrics {
    this.updateMetrics();
    return { ...this.metrics };
  }

  getSessions(): SessionInfo[] {
    return Array.from(this.sessions.values());
  }

  getSessionsByTransport(transportType: 'stdio' | 'http' | 'sse'): SessionInfo[] {
    return Array.from(this.sessions.values()).filter(
      session => session.transportType === transportType
    );
  }

  getConfig(): Required<SessionConfig> {
    return { ...this.config };
  }

  async shutdown(): Promise<void> {
    logger.info('SessionManager shutting down');
    
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
    }
    
    await this.terminateAllSessions('shutdown');
    this.removeAllListeners();
    
    logger.info('SessionManager shutdown complete');
  }
}

// Export singleton instance
export const sessionManager = new SessionManager();
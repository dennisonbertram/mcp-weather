# Task 0004: Session Management System

## Overview
Implement a robust session management system that works across all transport types (HTTP, SSE, stdio), providing session lifecycle management, activity tracking, cleanup, and monitoring capabilities.

## Dependencies
- **Prerequisites**: Task 0001 (Transport Abstraction) must be complete
- **Parallel Tasks**: Can work alongside 0002 (HTTP), 0003 (SSE), 0005 (Config)
- **Enhances**: Tasks 0002 and 0003 by providing shared session logic

## Implementation Requirements

### 1. Core Session Manager
Create centralized session management system.

**File**: `src/sessions/manager.ts`

**Implementation**:
```typescript
import { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { EventEmitter } from 'events';
import { logger } from '../logger.js';
import { v4 as uuidv4 } from 'uuid';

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

    const sessionId = this.generateSessionId();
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
    const session = this.sessions.get(sessionId);
    
    if (session && session.state === 'expired') {
      logger.warn('Attempted to access expired session', { sessionId });
      return undefined;
    }
    
    return session;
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
      this.metrics.totalRequests++;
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

  private generateSessionId(): string {
    // Generate UUID with transport prefix for debugging
    return uuidv4();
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
    this.metrics.averageSessionDuration = 
      (currentAvg * (totalTerminated - 1) + duration) / totalTerminated;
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

  hasSession(sessionId: string): boolean {
    return this.sessions.has(sessionId);
  }

  getConfig(): Required<SessionConfig> {
    return { ...this.config };
  }

  updateConfig(newConfig: Partial<SessionConfig>): void {
    this.config = { ...this.config, ...newConfig };
    logger.info('SessionManager config updated', this.config);
    
    // Restart cleanup timer with new interval if changed
    if (newConfig.cleanupInterval !== undefined) {
      if (this.cleanupTimer) {
        clearInterval(this.cleanupTimer);
      }
      this.startCleanupTimer();
    }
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
```

### 2. Session Middleware
Create middleware for session handling in transports.

**File**: `src/sessions/middleware.ts`

**Implementation**:
```typescript
import { Request, Response, NextFunction } from 'express';
import { sessionManager } from './manager.js';
import { logger } from '../logger.js';

export interface SessionRequest extends Request {
  sessionId?: string;
  session?: SessionInfo;
}

export function sessionMiddleware(
  transportType: 'http' | 'sse'
): (req: SessionRequest, res: Response, next: NextFunction) => void {
  return (req: SessionRequest, res: Response, next: NextFunction) => {
    // Extract session ID from headers
    const sessionId = req.headers['mcp-session-id'] as string || 
                     req.headers['x-connection-id'] as string;
    
    if (sessionId) {
      const session = sessionManager.getSession(sessionId);
      
      if (session) {
        req.sessionId = sessionId;
        req.session = session;
        sessionManager.updateActivity(sessionId, false);
        logger.debug('Session attached to request', { sessionId });
      } else {
        logger.warn('Invalid session ID in request', { sessionId });
      }
    }
    
    next();
  };
}

export function requireSession(
  req: SessionRequest, 
  res: Response, 
  next: NextFunction
): void {
  if (!req.session) {
    res.status(401).json({
      error: 'Session required',
      message: 'Please initialize a session first'
    });
    return;
  }
  
  next();
}

export function sessionLimiter(
  req: SessionRequest,
  res: Response,
  next: NextFunction
): void {
  const metrics = sessionManager.getMetrics();
  
  if (metrics.totalSessions >= sessionManager.getConfig().maxSessions) {
    res.status(503).json({
      error: 'Service temporarily unavailable',
      message: 'Maximum concurrent sessions reached',
      retryAfter: 60
    });
    return;
  }
  
  next();
}
```

### 3. Session Monitoring API
Add monitoring endpoints for session management.

**File**: `src/sessions/monitoring.ts`

**Implementation**:
```typescript
import { Router, Request, Response } from 'express';
import { sessionManager } from './manager.js';

export function createSessionMonitoringRouter(): Router {
  const router = Router();
  
  // Get all sessions
  router.get('/api/sessions', (req: Request, res: Response) => {
    const sessions = sessionManager.getSessions().map(session => ({
      id: session.id,
      transportType: session.transportType,
      state: session.state,
      created: session.created,
      lastActivity: session.lastActivity,
      requestCount: session.requestCount,
      duration: Date.now() - session.created.getTime()
    }));
    
    res.json({
      sessions,
      count: sessions.length,
      maxSessions: sessionManager.getConfig().maxSessions
    });
  });
  
  // Get session metrics
  router.get('/api/sessions/metrics', (req: Request, res: Response) => {
    res.json(sessionManager.getMetrics());
  });
  
  // Get specific session
  router.get('/api/sessions/:id', (req: Request, res: Response) => {
    const session = sessionManager.getSession(req.params.id);
    
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    
    res.json({
      ...session,
      duration: Date.now() - session.created.getTime()
    });
  });
  
  // Terminate specific session
  router.delete('/api/sessions/:id', async (req: Request, res: Response) => {
    try {
      await sessionManager.terminateSession(
        req.params.id,
        req.body.reason || 'admin'
      );
      res.json({ terminated: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // Update session config
  router.patch('/api/sessions/config', (req: Request, res: Response) => {
    sessionManager.updateConfig(req.body);
    res.json(sessionManager.getConfig());
  });
  
  // Get session config
  router.get('/api/sessions/config', (req: Request, res: Response) => {
    res.json(sessionManager.getConfig());
  });
  
  return router;
}
```

## Testing Strategy

### Phase 1: Unit Tests
**File**: `tests/sessions/manager.test.ts`

```typescript
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { SessionManager } from '../../src/sessions/manager';

describe('SessionManager', () => {
  let manager: SessionManager;
  
  beforeEach(() => {
    manager = new SessionManager({
      maxSessions: 5,
      sessionTimeout: 1000,
      inactivityTimeout: 500,
      cleanupInterval: 100
    });
  });
  
  afterEach(async () => {
    await manager.shutdown();
  });
  
  it('should create and retrieve sessions', () => {
    const mockTransport = {} as any;
    const session = manager.createSession(mockTransport, 'http');
    
    expect(session.id).toBeDefined();
    expect(session.transportType).toBe('http');
    expect(manager.hasSession(session.id)).toBe(true);
    expect(manager.getSession(session.id)).toBe(session);
  });
  
  it('should enforce session limits', () => {
    const mockTransport = {} as any;
    
    // Create max sessions
    for (let i = 0; i < 5; i++) {
      manager.createSession(mockTransport, 'http');
    }
    
    // Should throw on exceeding limit
    expect(() => {
      manager.createSession(mockTransport, 'http');
    }).toThrow('Maximum sessions');
  });
  
  it('should track session activity', () => {
    const mockTransport = {} as any;
    const session = manager.createSession(mockTransport, 'http');
    const initialActivity = session.lastActivity;
    
    // Wait a bit
    setTimeout(() => {
      manager.updateActivity(session.id);
      expect(session.lastActivity.getTime()).toBeGreaterThan(
        initialActivity.getTime()
      );
      expect(session.requestCount).toBe(1);
    }, 10);
  });
  
  it('should clean up expired sessions', async () => {
    const mockTransport = { close: vi.fn() } as any;
    const session = manager.createSession(mockTransport, 'http');
    
    // Wait for session to expire
    await new Promise(resolve => setTimeout(resolve, 1200));
    
    // Session should be gone
    expect(manager.hasSession(session.id)).toBe(false);
    expect(mockTransport.close).toHaveBeenCalled();
  });
});
```

### Phase 2: Integration Tests
Test session management across transports.

```bash
# Test session creation and limits
cat > test-sessions.sh << 'EOF'
#!/bin/bash

API_URL="http://localhost:3000"

echo "Testing session management..."

# Get initial metrics
echo "Initial metrics:"
curl -s $API_URL/api/sessions/metrics | jq .

# Create multiple sessions
for i in {1..5}; do
  SESSION=$(curl -s -X POST $API_URL/mcp \
    -H "Content-Type: application/json" \
    -d '{"jsonrpc":"2.0","method":"initialize","params":{},"id":1}' \
    -D - | grep -i mcp-session-id | cut -d' ' -f2 | tr -d '\r')
  echo "Created session $i: $SESSION"
done

# Check session count
echo "Current sessions:"
curl -s $API_URL/api/sessions | jq '.count'

# Try to exceed limit
echo "Attempting to exceed session limit:"
curl -X POST $API_URL/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"initialize","params":{},"id":1}'

# Get updated metrics
echo "Updated metrics:"
curl -s $API_URL/api/sessions/metrics | jq .
EOF

chmod +x test-sessions.sh
./test-sessions.sh
```

## Success Criteria
- [ ] SessionManager tracks all active sessions
- [ ] Session limits enforced across transports
- [ ] Activity tracking updates lastActivity
- [ ] Expired sessions cleaned up automatically
- [ ] Idle detection after inactivity timeout
- [ ] Metrics accurately track session stats
- [ ] Daily stats reset at midnight
- [ ] Monitoring API provides session info
- [ ] Session events emitted correctly
- [ ] Graceful shutdown terminates all sessions
- [ ] Configuration updates applied dynamically
- [ ] Memory efficient with many sessions

## Error Handling
- Session limit exceeded: Clear error with retry guidance
- Invalid session ID: Return undefined, log warning
- Transport close failure: Log error, continue cleanup
- Metrics calculation error: Use fallback values
- Config validation: Reject invalid values

## Performance Targets
- Session creation: < 5ms
- Session lookup: < 1ms
- Activity update: < 1ms
- Cleanup cycle: < 100ms for 100 sessions
- Memory per session: < 1KB metadata
- Event emission: < 1ms

## Security Considerations
- Session ID generation uses cryptographic random
- No sensitive data in session metadata
- Session timeout prevents resource exhaustion
- Activity tracking prevents session hijacking
- Admin API requires authentication (future)

## Configuration
Environment variables:
```bash
MCP_MAX_SESSIONS=100
MCP_SESSION_TIMEOUT=3600000
MCP_INACTIVITY_TIMEOUT=1800000
MCP_CLEANUP_INTERVAL=60000
MCP_ENABLE_METRICS=true
```

## Completion Checklist
- [ ] SessionManager class implemented
- [ ] Session lifecycle methods working
- [ ] Activity tracking functional
- [ ] Cleanup timer running
- [ ] Metrics calculation accurate
- [ ] Event emission working
- [ ] Middleware functions created
- [ ] Monitoring API implemented
- [ ] Unit tests passing
- [ ] Integration tests successful
- [ ] Documentation complete
- [ ] Performance targets met

## Notes for Parallel Development
- Task 0002 (HTTP) integrates SessionManager
- Task 0003 (SSE) uses session tracking
- Task 0005 (Config) extends session configuration
- Task 0006 (Testing) tests session scenarios
- Task 0007 (Docs) documents session lifecycle
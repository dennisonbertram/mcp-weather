/**
 * Express middleware for session management
 * Provides session handling for HTTP and SSE transports
 */

import { Request, Response, NextFunction } from 'express';
import { sessionManager, SessionInfo } from './manager.js';
import { createLogger } from '../logger.js';

const logger = createLogger({ namespace: 'session-middleware' });

export interface SessionRequest extends Request {
  sessionId?: string;
  session?: SessionInfo;
}

/**
 * Middleware to attach session information to requests
 */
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

/**
 * Middleware to require a valid session
 */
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

/**
 * Middleware to enforce session limits
 */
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
/**
 * Session management module exports
 * Provides unified session handling for all transports
 */

export { 
  SessionManager, 
  SessionInfo, 
  SessionConfig,
  SessionMetrics,
  sessionManager 
} from './manager.js';

export { 
  sessionMiddleware,
  requireSession,
  sessionLimiter,
  SessionRequest 
} from './middleware.js';

export { 
  createSessionMonitoringRouter 
} from './monitoring.js';
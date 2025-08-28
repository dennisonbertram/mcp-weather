/**
 * Monitoring API for session management
 * Provides endpoints to monitor and manage sessions
 */

import { Router, Request, Response } from 'express';
import { sessionManager } from './manager.js';

/**
 * Creates the session monitoring router
 */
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
    const sessionId = req.params.id;
    if (!sessionId) {
      res.status(400).json({ error: 'Session ID required' });
      return;
    }
    
    const session = sessionManager.getSession(sessionId);
    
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
    const sessionId = req.params.id;
    if (!sessionId) {
      res.status(400).json({ error: 'Session ID required' });
      return;
    }
    
    try {
      await sessionManager.terminateSession(
        sessionId,
        req.body.reason || 'admin'
      );
      res.json({ terminated: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // Update session config (for testing/development)
  router.patch('/api/sessions/config', (req: Request, res: Response) => {
    // Note: In production, this should be restricted
    // Currently not implemented in SessionManager
    res.status(501).json({ 
      error: 'Not implemented',
      message: 'Config update not supported in this version'
    });
  });
  
  // Get session config
  router.get('/api/sessions/config', (req: Request, res: Response) => {
    res.json(sessionManager.getConfig());
  });
  
  return router;
}
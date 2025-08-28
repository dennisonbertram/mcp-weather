/**
 * Tests for SessionManager - TDD implementation
 * Testing session lifecycle management
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SessionManager } from '../../src/sessions/manager.js';
import { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';

describe('SessionManager', () => {
  let manager: SessionManager;
  
  beforeEach(() => {
    // Create manager with test configuration
    manager = new SessionManager({
      maxSessions: 5,
      sessionTimeout: 1000, // 1 second for testing
      inactivityTimeout: 500, // 0.5 seconds for testing
      cleanupInterval: 100, // 100ms for testing
      enableMetrics: true
    });
  });
  
  afterEach(async () => {
    // Clean up after each test
    await manager.shutdown();
  });
  
  describe('Session Limits', () => {
    it('should enforce maximum session limit', () => {
      // Arrange
      const mockTransport = {} as Transport;
      
      // Act - Create max sessions (5)
      for (let i = 0; i < 5; i++) {
        const session = manager.createSession(mockTransport, 'http');
        expect(session).toBeDefined();
      }
      
      // Assert - Should throw when exceeding limit
      expect(() => {
        manager.createSession(mockTransport, 'http');
      }).toThrow('Maximum sessions');
    });
    
    it('should throw error with correct message when limit exceeded', () => {
      // Arrange
      const mockTransport = {} as Transport;
      
      // Act - Fill up sessions
      for (let i = 0; i < 5; i++) {
        manager.createSession(mockTransport, 'http');
      }
      
      // Assert - Check exact error message
      expect(() => {
        manager.createSession(mockTransport, 'http');
      }).toThrowError('Maximum sessions (5) reached');
    });
    
    it('should emit error event when session limit exceeded', () => {
      // Arrange
      const mockTransport = {} as Transport;
      const errorHandler = vi.fn();
      manager.on('error', errorHandler);
      
      // Act - Fill up sessions
      for (let i = 0; i < 5; i++) {
        manager.createSession(mockTransport, 'http');
      }
      
      // Try to create one more
      try {
        manager.createSession(mockTransport, 'http');
      } catch (e) {
        // Expected to throw
      }
      
      // Assert
      expect(errorHandler).toHaveBeenCalled();
      expect(errorHandler).toHaveBeenCalledWith(expect.objectContaining({
        message: 'Maximum sessions (5) reached'
      }));
    });
  });
  
  describe('Session Creation and Retrieval', () => {
    it('should create a new session with unique ID', () => {
      // Arrange
      const mockTransport = {} as Transport;
      const transportType = 'http';
      const metadata = { clientId: 'test-client' };
      
      // Act
      const session = manager.createSession(mockTransport, transportType, metadata);
      
      // Assert
      expect(session).toBeDefined();
      expect(session.id).toBeDefined();
      expect(session.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/); // UUID format
      expect(session.transport).toBe(mockTransport);
      expect(session.transportType).toBe(transportType);
      expect(session.metadata).toEqual(metadata);
      expect(session.state).toBe('active');
      expect(session.created).toBeInstanceOf(Date);
      expect(session.lastActivity).toBeInstanceOf(Date);
      expect(session.requestCount).toBe(0);
    });
    
    it('should retrieve an existing session by ID', () => {
      // Arrange
      const mockTransport = {} as Transport;
      const session = manager.createSession(mockTransport, 'http');
      
      // Act
      const retrieved = manager.getSession(session.id);
      
      // Assert
      expect(retrieved).toBeDefined();
      expect(retrieved).toEqual(session);
      expect(retrieved?.id).toBe(session.id);
    });
    
    it('should check if session exists', () => {
      // Arrange
      const mockTransport = {} as Transport;
      const session = manager.createSession(mockTransport, 'http');
      
      // Act & Assert
      expect(manager.hasSession(session.id)).toBe(true);
      expect(manager.hasSession('non-existent-id')).toBe(false);
    });
    
    it('should create multiple sessions with different IDs', () => {
      // Arrange
      const mockTransport = {} as Transport;
      
      // Act
      const session1 = manager.createSession(mockTransport, 'http');
      const session2 = manager.createSession(mockTransport, 'sse');
      
      // Assert
      expect(session1.id).not.toBe(session2.id);
      expect(manager.hasSession(session1.id)).toBe(true);
      expect(manager.hasSession(session2.id)).toBe(true);
    });
  });
  
  describe('Session Termination', () => {
    it('should terminate a session and remove it from manager', async () => {
      // Arrange
      const mockTransport = {} as Transport;
      const session = manager.createSession(mockTransport, 'http');
      
      // Act
      await manager.terminateSession(session.id);
      
      // Assert
      expect(manager.hasSession(session.id)).toBe(false);
      expect(manager.getSession(session.id)).toBeUndefined();
    });
    
    it('should close transport if it has a close method', async () => {
      // Arrange
      const mockClose = vi.fn().mockResolvedValue(undefined);
      const mockTransport = { close: mockClose } as any;
      const session = manager.createSession(mockTransport, 'http');
      
      // Act
      await manager.terminateSession(session.id);
      
      // Assert
      expect(mockClose).toHaveBeenCalled();
    });
    
    it('should emit sessionTerminated event', async () => {
      // Arrange
      const mockTransport = {} as Transport;
      const session = manager.createSession(mockTransport, 'http');
      const terminatedHandler = vi.fn();
      manager.on('sessionTerminated', terminatedHandler);
      
      // Act
      await manager.terminateSession(session.id, 'manual');
      
      // Assert
      expect(terminatedHandler).toHaveBeenCalledWith(
        expect.objectContaining({ id: session.id }),
        'manual'
      );
    });
    
    it('should handle terminating non-existent session gracefully', async () => {
      // Act & Assert - Should not throw
      await expect(manager.terminateSession('non-existent')).resolves.not.toThrow();
    });
    
    it('should terminate all sessions when terminateAllSessions called', async () => {
      // Arrange
      const mockTransport = {} as Transport;
      const session1 = manager.createSession(mockTransport, 'http');
      const session2 = manager.createSession(mockTransport, 'sse');
      const session3 = manager.createSession(mockTransport, 'http');
      
      // Act
      await manager.terminateAllSessions('shutdown');
      
      // Assert
      expect(manager.hasSession(session1.id)).toBe(false);
      expect(manager.hasSession(session2.id)).toBe(false);
      expect(manager.hasSession(session3.id)).toBe(false);
    });
  });
  
  describe('Cleanup Timer', () => {
    it('should automatically clean up expired sessions', async () => {
      // Arrange - Create manager with very short timeouts
      const testManager = new SessionManager({
        maxSessions: 5,
        sessionTimeout: 100, // 100ms
        inactivityTimeout: 50,
        cleanupInterval: 50, // 50ms cleanup interval
        enableMetrics: true
      });
      
      const mockTransport = {} as Transport;
      const session = testManager.createSession(mockTransport, 'http');
      
      // Act - Wait for session to expire
      await new Promise(resolve => setTimeout(resolve, 200));
      
      // Assert - Session should be gone
      expect(testManager.hasSession(session.id)).toBe(false);
      
      await testManager.shutdown();
    });
    
    it('should mark inactive sessions as idle', async () => {
      // Arrange - Create manager with short inactivity timeout
      const testManager = new SessionManager({
        maxSessions: 5,
        sessionTimeout: 1000,
        inactivityTimeout: 50, // 50ms inactivity
        cleanupInterval: 50,
        enableMetrics: true
      });
      
      const mockTransport = {} as Transport;
      const session = testManager.createSession(mockTransport, 'http');
      
      // Act - Wait for inactivity timeout
      await new Promise(resolve => setTimeout(resolve, 100));
      
      // Assert - Session should be idle
      const idleSession = testManager.getSession(session.id);
      expect(idleSession?.state).toBe('idle');
      
      await testManager.shutdown();
    });
    
    it('should emit sessionIdle event when session becomes idle', async () => {
      // Arrange
      const testManager = new SessionManager({
        maxSessions: 5,
        sessionTimeout: 1000,
        inactivityTimeout: 50,
        cleanupInterval: 50,
        enableMetrics: true
      });
      
      const mockTransport = {} as Transport;
      const session = testManager.createSession(mockTransport, 'http');
      const idleHandler = vi.fn();
      testManager.on('sessionIdle', idleHandler);
      
      // Act - Wait for idle timeout (needs cleanup cycle to run)
      await new Promise(resolve => setTimeout(resolve, 150));
      
      // Assert
      expect(idleHandler).toHaveBeenCalledWith(
        expect.objectContaining({ id: session.id })
      );
      
      await testManager.shutdown();
    });
  });
  
  describe('Activity Tracking', () => {
    it('should update session last activity timestamp', async () => {
      // Arrange
      const mockTransport = {} as Transport;
      const session = manager.createSession(mockTransport, 'http');
      const originalActivity = session.lastActivity;
      
      // Act - Wait a bit then update activity
      await new Promise(resolve => setTimeout(resolve, 10));
      manager.updateActivity(session.id);
      
      // Assert
      const updated = manager.getSession(session.id);
      expect(updated).toBeDefined();
      expect(updated!.lastActivity.getTime()).toBeGreaterThan(originalActivity.getTime());
      expect(updated!.requestCount).toBe(1);
    });
    
    it('should increment request count when updating activity', () => {
      // Arrange
      const mockTransport = {} as Transport;
      const session = manager.createSession(mockTransport, 'http');
      
      // Act - Update activity multiple times
      manager.updateActivity(session.id);
      manager.updateActivity(session.id);
      manager.updateActivity(session.id);
      
      // Assert
      const updated = manager.getSession(session.id);
      expect(updated!.requestCount).toBe(3);
    });
    
    it('should allow updating without incrementing request count', () => {
      // Arrange
      const mockTransport = {} as Transport;
      const session = manager.createSession(mockTransport, 'http');
      
      // Act
      manager.updateActivity(session.id, false);
      manager.updateActivity(session.id, false);
      
      // Assert
      const updated = manager.getSession(session.id);
      expect(updated!.requestCount).toBe(0);
    });
    
    it('should handle updating non-existent session gracefully', () => {
      // Act & Assert - Should not throw
      expect(() => {
        manager.updateActivity('non-existent-id');
      }).not.toThrow();
    });
    
    it('should change state from idle to active when activity updated', () => {
      // Arrange
      const mockTransport = {} as Transport;
      const session = manager.createSession(mockTransport, 'http');
      // Manually set state to idle for testing
      session.state = 'idle';
      
      // Act
      manager.updateActivity(session.id);
      
      // Assert
      const updated = manager.getSession(session.id);
      expect(updated!.state).toBe('active');
    });
  });
});
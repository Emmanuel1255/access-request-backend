// src/services/accessControl.service.js
const { AccessLog, Request, User } = require('../models');
const { Op } = require('sequelize');
const QRService = require('./qr.service');
const UnifiedNotificationService = require('./unifiedNotification.service');
const logger = require('../utils/logger');

class AccessControlService {
  constructor() {
    this.facilitiesConfig = {
      'main_building': {
        name: 'Main Office Building',
        gates: ['main_entrance', 'staff_entrance', 'visitor_entrance'],
        accessTypes: ['physical_entry', 'facility_access'],
        securityLevel: 'medium'
      },
      'data_center': {
        name: 'Data Center Facility',
        gates: ['dc_entrance', 'server_room', 'network_room'],
        accessTypes: ['facility_access', 'system_access'],
        securityLevel: 'high'
      },
      'warehouse': {
        name: 'Warehouse Facility',
        gates: ['loading_dock', 'storage_entrance'],
        accessTypes: ['physical_entry', 'facility_access'],
        securityLevel: 'low'
      }
    };

    this.accessTypes = {
      'physical_entry': 'Physical Building Entry',
      'facility_access': 'Facility Access',
      'system_access': 'System Access',
      'gate_access': 'Gate Access',
      'building_access': 'Building Access'
    };
  }

  
  /**
   * Process QR scan for access control
   */
  async processQRScan(scanData) {
    try {
      const {
        qrData,
        scanLocation,
        scanDevice,
        guardInfo,
        requestContext
      } = scanData;

      // Extract access context
      const accessContext = {
        accessPoint: scanLocation.accessPoint,
        accessType: scanLocation.accessType || 'physical_entry',
        guardId: guardInfo?.guardId,
        guardName: guardInfo?.guardName,
        facilityId: scanLocation.facilityId,
        gateId: scanLocation.gateId,
        ipAddress: requestContext?.ipAddress,
        userAgent: requestContext?.userAgent,
        deviceInfo: scanDevice || {},
        location: scanLocation.coordinates || {},
        notes: scanLocation.notes || ''
      };

      // Process the access attempt
      const result = await QRService.processAccessAttempt(qrData, accessContext);

      // Send notifications based on result
      if (result.success && result.accessGranted) {
        await this.notifyAccessGranted(result);
      } else {
        await this.notifyAccessDenied(result, accessContext);
      }

      // Additional security checks for high-security facilities
      if (scanLocation.facilityId && this.facilitiesConfig[scanLocation.facilityId]) {
        const facility = this.facilitiesConfig[scanLocation.facilityId];
        if (facility.securityLevel === 'high') {
          await this.performEnhancedSecurityCheck(result, accessContext);
        }
      }

      return result;

    } catch (error) {
      logger.error('QR scan processing failed:', error);
      return {
        success: false,
        error: 'Scan processing failed',
        accessGranted: false
      };
    }
  }

  /**
   * Verify manual access code entry
   */
  async verifyManualAccess(accessData) {
    try {
      const {
        accessCode,
        accessPoint,
        accessType = 'physical_entry',
        guardId,
        guardName,
        facilityId,
        gateId,
        requestContext
      } = accessData;

      // Find request by access code
      const requests = await Request.findAll({
        where: {
          qrCodeData: { [Op.like]: `%${accessCode}%` }
        },
        include: [
          {
            model: User,
            as: 'requester',
            attributes: ['id', 'username', 'email']
          }
        ]
      });

      let validRequest = null;
      for (const request of requests) {
        const qrInfo = request.getQRCodeInfo();
        if (qrInfo && qrInfo.accessCode === accessCode && qrInfo.isActive) {
          validRequest = request;
          break;
        }
      }

      if (!validRequest) {
        // Log denied access
        await QRService.logAccessAttempt({
          accessCode,
          accessPoint,
          accessType,
          accessResult: 'denied',
          denialReason: 'Invalid access code',
          guardId,
          guardName,
          facilityId,
          gateId,
          accessMethod: 'manual_entry',
          ipAddress: requestContext?.ipAddress,
          userAgent: requestContext?.userAgent
        });

        return {
          success: false,
          error: 'Invalid access code',
          accessGranted: false
        };
      }

      // Check if request is approved and not expired
      if (validRequest.status !== 'approved') {
        await QRService.logAccessAttempt({
          requestId: validRequest.id,
          userId: validRequest.requesterId,
          accessCode,
          accessPoint,
          accessType,
          accessResult: 'denied',
          denialReason: 'Request not approved',
          guardId,
          guardName,
          facilityId,
          gateId,
          accessMethod: 'manual_entry'
        });

        return {
          success: false,
          error: 'Request not approved',
          accessGranted: false
        };
      }

      const qrInfo = validRequest.getQRCodeInfo();
      if (qrInfo.expiresAt && new Date() > new Date(qrInfo.expiresAt)) {
        await QRService.logAccessAttempt({
          requestId: validRequest.id,
          userId: validRequest.requesterId,
          accessCode,
          accessPoint,
          accessType,
          accessResult: 'expired',
          denialReason: 'Access code expired',
          guardId,
          guardName,
          facilityId,
          gateId,
          accessMethod: 'manual_entry'
        });

        return {
          success: false,
          error: 'Access code has expired',
          accessGranted: false
        };
      }

      // Log successful access
      const accessLog = await QRService.logAccessAttempt({
        requestId: validRequest.id,
        userId: validRequest.requesterId,
        accessCode,
        accessPoint,
        accessType,
        accessResult: 'granted',
        guardId,
        guardName,
        facilityId,
        gateId,
        accessMethod: 'manual_entry',
        ipAddress: requestContext?.ipAddress,
        userAgent: requestContext?.userAgent
      });

      const result = {
        success: true,
        accessGranted: true,
        accessLogId: accessLog.id,
        sessionId: accessLog.sessionId,
        requestInfo: {
          id: validRequest.id,
          requestNumber: validRequest.requestNumber,
          title: validRequest.title,
          requester: {
            id: validRequest.requester.id,
            username: validRequest.requester.username,
            email: validRequest.requester.email
          }
        }
      };

      // Send notification
      await this.notifyAccessGranted(result);

      return result;

    } catch (error) {
      logger.error('Manual access verification failed:', error);
      return {
        success: false,
        error: 'Verification failed',
        accessGranted: false
      };
    }
  }

  /**
   * Record exit for ongoing access session
   */
  async recordExit(sessionData) {
    try {
      const { sessionId, accessLogId, exitNotes, guardId } = sessionData;

      let accessLog;
      if (accessLogId) {
        accessLog = await AccessLog.findByPk(accessLogId);
      } else if (sessionId) {
        accessLog = await AccessLog.findOne({
          where: { sessionId, isActive: true }
        });
      }

      if (!accessLog) {
        return { success: false, error: 'Active access session not found' };
      }

      await accessLog.recordExit();

      if (exitNotes) {
        const currentNotes = accessLog.notes || '';
        accessLog.notes = currentNotes + (currentNotes ? '\n' : '') + `Exit: ${exitNotes}`;
        await accessLog.save();
      }

      logger.info(`Exit recorded for session ${accessLog.sessionId}`);

      return {
        success: true,
        exitRecorded: true,
        duration: accessLog.getDurationFormatted(),
        sessionId: accessLog.sessionId
      };

    } catch (error) {
      logger.error('Exit recording failed:', error);
      return { success: false, error: 'Exit recording failed' };
    }
  }

  /**
   * Get active access sessions
   */
  async getActiveSessions(filters = {}) {
    try {
      const whereClause = {
        isActive: true,
        exitTime: null
      };

      // Apply filters
      if (filters.facilityId) whereClause.facilityId = filters.facilityId;
      if (filters.gateId) whereClause.gateId = filters.gateId;
      if (filters.accessType) whereClause.accessType = filters.accessType;
      if (filters.userId) whereClause.userId = filters.userId;
      if (filters.guardId) whereClause.guardId = filters.guardId;

      const activeSessions = await AccessLog.findAll({
        where: whereClause,
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'username', 'email'],
            required: false
          },
          {
            model: Request,
            as: 'request',
            attributes: ['id', 'requestNumber', 'title'],
            required: false
          }
        ],
        order: [['entryTime', 'DESC']]
      });

      const sessions = activeSessions.map(session => ({
        ...session.getAccessSummary(),
        user: session.user ? {
          id: session.user.id,
          username: session.user.username,
          email: session.user.email
        } : null,
        request: session.request ? {
          id: session.request.id,
          requestNumber: session.request.requestNumber,
          title: session.request.title
        } : null,
        currentDuration: session.entryTime ? 
          Math.round((new Date() - new Date(session.entryTime)) / (1000 * 60)) + ' minutes' : 'N/A'
      }));

      return {
        success: true,
        activeSessions: sessions,
        totalActive: sessions.length
      };

    } catch (error) {
      logger.error('Failed to get active sessions:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get access history with filtering
   */
  async getAccessHistory(filters = {}) {
    try {
      const {
        startDate,
        endDate,
        accessResult,
        accessType,
        facilityId,
        gateId,
        userId,
        guardId,
        page = 1,
        limit = 50
      } = filters;

      const whereClause = {};
      const offset = (page - 1) * limit;

      // Date range filter
      if (startDate || endDate) {
        whereClause.entryTime = {};
        if (startDate) whereClause.entryTime[Op.gte] = new Date(startDate);
        if (endDate) whereClause.entryTime[Op.lte] = new Date(endDate);
      }

      // Other filters
      if (accessResult) whereClause.accessResult = accessResult;
      if (accessType) whereClause.accessType = accessType;
      if (facilityId) whereClause.facilityId = facilityId;
      if (gateId) whereClause.gateId = gateId;
      if (userId) whereClause.userId = userId;
      if (guardId) whereClause.guardId = guardId;

      const { count, rows } = await AccessLog.findAndCountAll({
        where: whereClause,
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'username', 'email'],
            required: false
          },
          {
            model: Request,
            as: 'request',
            attributes: ['id', 'requestNumber', 'title'],
            required: false
          }
        ],
        limit: parseInt(limit),
        offset,
        order: [['entryTime', 'DESC']]
      });

      const accessHistory = rows.map(log => ({
        ...log.getAccessSummary(),
        user: log.user ? {
          id: log.user.id,
          username: log.user.username,
          email: log.user.email
        } : null,
        request: log.request ? {
          id: log.request.id,
          requestNumber: log.request.requestNumber,
          title: log.request.title
        } : null,
        accessMethod: log.accessMethod,
        deviceInfo: log.getDeviceInfo(),
        location: log.getLocation()
      }));

      return {
        success: true,
        accessHistory,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: count,
          pages: Math.ceil(count / limit)
        }
      };

    } catch (error) {
      logger.error('Failed to get access history:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get access statistics
   */
  async getAccessStatistics(timeframe = '7d') {
    try {
      const timeframeMs = {
        '1d': 24 * 60 * 60 * 1000,
        '7d': 7 * 24 * 60 * 60 * 1000,
        '30d': 30 * 24 * 60 * 60 * 1000
      };

      const since = new Date(Date.now() - (timeframeMs[timeframe] || timeframeMs['7d']));

      const [
        totalAttempts,
        grantedAccess,
        deniedAccess,
        activeNow,
        byResult,
        byType,
        byFacility
      ] = await Promise.all([
        AccessLog.count({ where: { entryTime: { [Op.gte]: since } } }),
        AccessLog.count({ where: { entryTime: { [Op.gte]: since }, accessResult: 'granted' } }),
        AccessLog.count({ where: { entryTime: { [Op.gte]: since }, accessResult: 'denied' } }),
        AccessLog.count({ where: { isActive: true, exitTime: null } }),
        
        AccessLog.findAll({
          where: { entryTime: { [Op.gte]: since } },
          attributes: [
            'accessResult',
            [AccessLog.sequelize.fn('COUNT', '*'), 'count']
          ],
          group: ['accessResult'],
          raw: true
        }),

        AccessLog.findAll({
          where: { entryTime: { [Op.gte]: since } },
          attributes: [
            'accessType',
            [AccessLog.sequelize.fn('COUNT', '*'), 'count']
          ],
          group: ['accessType'],
          raw: true
        }),

        AccessLog.findAll({
          where: { entryTime: { [Op.gte]: since }, facilityId: { [Op.not]: null } },
          attributes: [
            'facilityId',
            [AccessLog.sequelize.fn('COUNT', '*'), 'count']
          ],
          group: ['facilityId'],
          raw: true
        })
      ]);

      return {
        success: true,
        timeframe,
        statistics: {
          total: totalAttempts,
          granted: grantedAccess,
          denied: deniedAccess,
          activeNow,
          successRate: totalAttempts > 0 ? Math.round((grantedAccess / totalAttempts) * 100) : 0,
          byResult: byResult.reduce((acc, item) => {
            acc[item.accessResult] = parseInt(item.count);
            return acc;
          }, {}),
          byType: byType.reduce((acc, item) => {
            acc[item.accessType] = parseInt(item.count);
            return acc;
          }, {}),
          byFacility: byFacility.reduce((acc, item) => {
            acc[item.facilityId] = parseInt(item.count);
            return acc;
          }, {})
        }
      };

    } catch (error) {
      logger.error('Failed to get access statistics:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Send access granted notification
   */
  async notifyAccessGranted(accessResult) {
    try {
      if (!accessResult.requestInfo || !accessResult.requestInfo.requester) {
        return;
      }

      await UnifiedNotificationService.sendNotification({
        userId: accessResult.requestInfo.requester.id,
        type: 'system_announcement',
        channels: ['in_app'],
        variables: {
          request_number: accessResult.requestInfo.requestNumber,
          access_point: accessResult.accessPoint || 'facility',
          access_time: new Date().toLocaleString()
        },
        priority: 'normal',
        relatedEntityType: 'request',
        relatedEntityId: accessResult.requestInfo.id,
        metadata: {
          accessLogId: accessResult.accessLogId,
          sessionId: accessResult.sessionId
        }
      });

    } catch (error) {
      logger.error('Failed to send access granted notification:', error);
    }
  }

  /**
   * Send access denied notification
   */
  async notifyAccessDenied(accessResult, accessContext) {
    try {
      // For security, we may not want to send notifications for denied access
      // This depends on your security policy
      logger.warn(`Access denied at ${accessContext.accessPoint}: ${accessResult.error}`);

    } catch (error) {
      logger.error('Failed to send access denied notification:', error);
    }
  }

  /**
   * Perform enhanced security check for high-security facilities
   */
  async performEnhancedSecurityCheck(result, accessContext) {
    try {
      // Additional security measures for high-security areas
      const securityFlags = [];

      // Check for multiple rapid access attempts
      const recentAttempts = await AccessLog.count({
        where: {
          userId: result.requestInfo?.requester?.id,
          entryTime: { [Op.gte]: new Date(Date.now() - 5 * 60 * 1000) }, // Last 5 minutes
          accessResult: 'granted'
        }
      });

      if (recentAttempts > 3) {
        securityFlags.push('rapid_multiple_access');
      }

      // Check for unusual access time
      const hour = new Date().getHours();
      if (hour < 6 || hour > 22) {
        securityFlags.push('unusual_time_access');
      }

      // Log security flags if any
      if (securityFlags.length > 0) {
        const accessLog = await AccessLog.findByPk(result.accessLogId);
        if (accessLog) {
          accessLog.setAccessFlags(securityFlags);
          await accessLog.save();
        }

        logger.warn(`Enhanced security flags for access ${result.accessLogId}:`, securityFlags);
      }

    } catch (error) {
      logger.error('Enhanced security check failed:', error);
    }
  }

  /**
   * Get facility configuration
   */
  getFacilities() {
    return {
      success: true,
      facilities: this.facilitiesConfig
    };
  }

  /**
   * Get access types
   */
  getAccessTypes() {
    return {
      success: true,
      accessTypes: this.accessTypes
    };
  }

  /**
   * Emergency revoke access
   */
  async emergencyRevokeAccess(requestId, reason) {
    try {
      // Revoke QR code
      const qrResult = await QRService.revokeQRCode(requestId, `Emergency: ${reason}`);
      
      // End all active sessions for this request
      const activeSessions = await AccessLog.findAll({
        where: {
          requestId,
          isActive: true,
          exitTime: null
        }
      });

      for (const session of activeSessions) {
        await session.recordExit();
        session.notes = (session.notes || '') + `\nEmergency exit: ${reason}`;
        await session.save();
      }

      logger.warn(`Emergency access revocation for request ${requestId}: ${reason}`);

      return {
        success: true,
        revokedSessions: activeSessions.length,
        qrRevoked: qrResult.success
      };

    } catch (error) {
      logger.error('Emergency access revocation failed:', error);
      return { success: false, error: error.message };
    }
  }
}

module.exports = new AccessControlService();
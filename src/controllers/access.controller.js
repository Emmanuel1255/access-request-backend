// src/controllers/access.controller.js
const { validationResult } = require('express-validator');
const { body, param, query } = require('express-validator');
const {asyncHandler, ResponseHelper} = require('../utils/helpers');
const QRService = require('../services/qr.service');
const AccessControlService = require('../services/accessControl.service');
const { Request } = require('../models');
const logger = require('../utils/logger');

class AccessController {
  /**
   * Generate QR code for approved request
   */
  generateRequestQR = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { requestId } = req.params;

    // Check if user has permission to generate QR for this request
    const request = await Request.findByPk(requestId);
    if (!request) {
      return ResponseHelper.notFound(res, 'Request not found');
    }

    // Only allow request owner, admins, or managers to generate QR codes
    if (request.requesterId !== req.user.id && !['admin', 'manager'].includes(req.user.role)) {
      return ResponseHelper.forbidden(res, 'Permission denied');
    }

    const result = await QRService.generateRequestQR(requestId);

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    logger.info(`QR code generated for request ${requestId} by ${req.user.username}`);

    return ResponseHelper.success(res, {
      qrCode: result.qrCode,
      generated: true
    }, 'QR code generated successfully');
  });

  /**
   * Get QR code image file
   */
  getQRCodeImage = asyncHandler(async (req, res) => {
    const { filename } = req.params;

    const result = await QRService.getQRCodeFile(filename);

    if (!result.success) {
      return ResponseHelper.notFound(res, 'QR code not found');
    }

    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Cache-Control', 'public, max-age=3600'); // Cache for 1 hour
    res.send(result.data);
  });

  /**
   * Process QR code scan for access control
   */
  processQRScan = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const {
      qrData,
      scanLocation,
      scanDevice,
      guardInfo
    } = req.body;

    const requestContext = {
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    };

    const result = await AccessControlService.processQRScan({
      qrData,
      scanLocation,
      scanDevice,
      guardInfo,
      requestContext
    });

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    const statusCode = result.accessGranted ? 200 : 403;
    const message = result.accessGranted ? 'Access granted' : 'Access denied';

    return ResponseHelper.success(res, result, message, statusCode);
  });

  /**
   * Verify manual access code
   */
  verifyManualAccess = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const {
      accessCode,
      accessPoint,
      accessType,
      facilityId,
      gateId,
      guardInfo,
      notes
    } = req.body;

    const requestContext = {
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    };

    const result = await AccessControlService.verifyManualAccess({
      accessCode,
      accessPoint,
      accessType,
      guardId: guardInfo?.guardId || req.user.id,
      guardName: guardInfo?.guardName || req.user.username,
      facilityId,
      gateId,
      notes,
      requestContext
    });

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    const statusCode = result.accessGranted ? 200 : 403;
    const message = result.accessGranted ? 'Access granted' : 'Access denied';

    return ResponseHelper.success(res, result, message, statusCode);
  });

  /**
   * Record exit for access session
   */
  recordExit = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { sessionId, accessLogId, exitNotes } = req.body;

    const result = await AccessControlService.recordExit({
      sessionId,
      accessLogId,
      exitNotes,
      guardId: req.user.id
    });

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    return ResponseHelper.success(res, result, 'Exit recorded successfully');
  });

  /**
   * Get active access sessions
   */
  getActiveSessions = asyncHandler(async (req, res) => {
    const {
      facilityId,
      gateId,
      accessType,
      userId,
      guardId
    } = req.query;

    const filters = {};
    if (facilityId) filters.facilityId = facilityId;
    if (gateId) filters.gateId = gateId;
    if (accessType) filters.accessType = accessType;
    if (userId) filters.userId = userId;
    if (guardId) filters.guardId = guardId;

    const result = await AccessControlService.getActiveSessions(filters);

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    return ResponseHelper.success(res, result.activeSessions, 'Active sessions retrieved successfully', 200, {
      totalActive: result.totalActive
    });
  });

  /**
   * Get access history
   */
  getAccessHistory = asyncHandler(async (req, res) => {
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
    } = req.query;

    const filters = {
      startDate,
      endDate,
      accessResult,
      accessType,
      facilityId,
      gateId,
      userId,
      guardId,
      page: parseInt(page),
      limit: parseInt(limit)
    };

    // Role-based filtering
    if (req.user.role === 'user') {
      filters.userId = req.user.id; // Users can only see their own access history
    }

    const result = await AccessControlService.getAccessHistory(filters);

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    return ResponseHelper.success(res, result.accessHistory, 'Access history retrieved successfully', 200, {
      pagination: result.pagination
    });
  });

  /**
   * Get access statistics
   */
  getAccessStatistics = asyncHandler(async (req, res) => {
    const { timeframe = '7d' } = req.query;

    // Only managers and admins can access statistics
    if (!['admin', 'manager'].includes(req.user.role)) {
      return ResponseHelper.forbidden(res, 'Permission denied');
    }

    const result = await AccessControlService.getAccessStatistics(timeframe);

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    return ResponseHelper.success(res, result.statistics, 'Access statistics retrieved successfully');
  });

  /**
   * Revoke QR code
   */
  revokeQRCode = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { requestId } = req.params;
    const { reason = 'Manual revocation' } = req.body;

    // Check permission
    const request = await Request.findByPk(requestId);
    if (!request) {
      return ResponseHelper.notFound(res, 'Request not found');
    }

    if (request.requesterId !== req.user.id && !['admin', 'manager'].includes(req.user.role)) {
      return ResponseHelper.forbidden(res, 'Permission denied');
    }

    const result = await QRService.revokeQRCode(requestId, reason);

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    logger.info(`QR code revoked for request ${requestId} by ${req.user.username}: ${reason}`);

    return ResponseHelper.success(res, result, 'QR code revoked successfully');
  });

  /**
   * Emergency revoke access
   */
  emergencyRevokeAccess = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    // Only admins can perform emergency revocations
    if (req.user.role !== 'admin') {
      return ResponseHelper.forbidden(res, 'Admin access required');
    }

    const { requestId } = req.params;
    const { reason } = req.body;

    const result = await AccessControlService.emergencyRevokeAccess(requestId, reason);

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    logger.warn(`Emergency access revocation performed by ${req.user.username} for request ${requestId}: ${reason}`);

    return ResponseHelper.success(res, result, 'Emergency revocation completed');
  });

  /**
   * Get facilities configuration
   */
  getFacilities = asyncHandler(async (req, res) => {
    const result = AccessControlService.getFacilities();
    return ResponseHelper.success(res, result.facilities, 'Facilities retrieved successfully');
  });

  /**
   * Get access types
   */
  getAccessTypes = asyncHandler(async (req, res) => {
    const result = AccessControlService.getAccessTypes();
    return ResponseHelper.success(res, result.accessTypes, 'Access types retrieved successfully');
  });

  /**
   * Verify QR code (without logging access)
   */
  verifyQRCode = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { qrData } = req.body;

    const result = await QRService.verifyQRCode(qrData, {
      verificationOnly: true,
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    });

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    return ResponseHelper.success(res, result, 'QR code verified successfully');
  });

  /**
   * Generate verification QR for access point
   */
  generateVerificationQR = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    // Only admins and managers can generate verification QRs
    if (!['admin', 'manager'].includes(req.user.role)) {
      return ResponseHelper.forbidden(res, 'Permission denied');
    }

    const {
      accessPoint,
      accessType,
      facilityId,
      gateId,
      validFor = 24
    } = req.body;

    const result = await QRService.generateVerificationQR({
      accessPoint,
      accessType,
      facilityId,
      gateId,
      validFor
    });

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    logger.info(`Verification QR generated for ${accessPoint} by ${req.user.username}`);

    return ResponseHelper.success(res, result.qrCode, 'Verification QR generated successfully');
  });

  /**
   * Get user's access permissions for a request
   */
  getRequestAccessPermissions = asyncHandler(async (req, res) => {
    const { requestId } = req.params;

    const request = await Request.findByPk(requestId);
    if (!request) {
      return ResponseHelper.notFound(res, 'Request not found');
    }

    // Check if user has access to this request
    if (request.requesterId !== req.user.id && !['admin', 'manager'].includes(req.user.role)) {
      return ResponseHelper.forbidden(res, 'Permission denied');
    }

    const qrInfo = request.getQRCodeInfo();
    const permissions = {
      canGenerateQR: request.status === 'approved' && (!qrInfo || !qrInfo.isActive),
      canRevokeQR: qrInfo && qrInfo.isActive,
      canViewAccessHistory: true,
      hasActiveQR: qrInfo && qrInfo.isActive,
      qrExpiry: qrInfo ? qrInfo.expiresAt : null,
      qrAccessCode: qrInfo && qrInfo.isActive ? qrInfo.accessCode : null
    };

    return ResponseHelper.success(res, permissions, 'Access permissions retrieved successfully');
  });

  /**
   * Cleanup expired QR codes
   */
  cleanupExpiredQRCodes = asyncHandler(async (req, res) => {
    // Only admins can perform cleanup
    if (req.user.role !== 'admin') {
      return ResponseHelper.forbidden(res, 'Admin access required');
    }

    const result = await QRService.cleanupExpiredQRCodes();

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    logger.info(`QR cleanup completed by ${req.user.username}: ${result.cleanedCount} codes cleaned`);

    return ResponseHelper.success(res, { cleanedCount: result.cleanedCount }, 'Cleanup completed successfully');
  });

  /**
   * Export access logs
   */
  exportAccessLogs = asyncHandler(async (req, res) => {
    const {
      format = 'csv',
      startDate,
      endDate,
      facilityId,
      accessResult
    } = req.query;

    // Only managers and admins can export logs
    if (!['admin', 'manager'].includes(req.user.role)) {
      return ResponseHelper.forbidden(res, 'Permission denied');
    }

    const filters = { startDate, endDate, facilityId, accessResult };
    const result = await AccessControlService.getAccessHistory({
      ...filters,
      limit: 10000 // Large limit for export
    });

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    if (format === 'csv') {
      const csvData = this.convertToCSV(result.accessHistory);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="access_logs_${new Date().toISOString().split('T')[0]}.csv"`);
      return res.send(csvData);
    } else {
      return ResponseHelper.success(res, result.accessHistory, 'Access logs exported successfully');
    }
  });

  /**
   * Convert access logs to CSV format
   */
  convertToCSV(accessLogs) {
    const headers = [
      'ID',
      'Request Number',
      'User',
      'Access Code',
      'Access Point',
      'Access Type',
      'Access Result',
      'Entry Time',
      'Exit Time',
      'Duration',
      'Guard',
      'Facility',
      'Gate',
      'Denial Reason',
      'Notes'
    ];

    const csvRows = [headers.join(',')];

    accessLogs.forEach(log => {
      const row = [
        log.id,
        `"${log.request?.requestNumber || 'N/A'}"`,
        `"${log.user?.username || 'Unknown'}"`,
        log.accessCode,
        `"${log.accessPoint}"`,
        log.accessType,
        log.accessResult,
        log.entryTime,
        log.exitTime || 'N/A',
        log.duration,
        `"${log.guardName || 'N/A'}"`,
        log.facilityId || 'N/A',
        log.gateId || 'N/A',
        `"${log.denialReason || 'N/A'}"`,
        `"${log.notes || 'N/A'}"`
      ];
      csvRows.push(row.join(','));
    });

    return csvRows.join('\n');
  }

  /**
   * Get dashboard data for guard interface
   */
  getGuardDashboard = asyncHandler(async (req, res) => {
    const { facilityId, gateId } = req.query;

    // Get active sessions for this guard's area
    const activeSessionsResult = await AccessControlService.getActiveSessions({
      facilityId,
      gateId,
      guardId: req.user.id
    });

    // Get recent access attempts (last 24 hours)
    const recentAccessResult = await AccessControlService.getAccessHistory({
      startDate: new Date(Date.now() - 24 * 60 * 60 * 1000),
      facilityId,
      gateId,
      guardId: req.user.id,
      limit: 20
    });

    // Get statistics for today
    const statsResult = await AccessControlService.getAccessStatistics('1d');

    const dashboardData = {
      activeSessions: activeSessionsResult.success ? activeSessionsResult.activeSessions : [],
      recentAccess: recentAccessResult.success ? recentAccessResult.accessHistory : [],
      todayStats: statsResult.success ? statsResult.statistics : {},
      guard: {
        id: req.user.id,
        name: req.user.username,
        facilityId,
        gateId
      }
    };

    return ResponseHelper.success(res, dashboardData, 'Guard dashboard data retrieved successfully');
  });
}

// Validation rules
const generateRequestQRValidation = [
  param('requestId').isInt().withMessage('Valid request ID is required')
];

const processQRScanValidation = [
  body('qrData').notEmpty().withMessage('QR data is required'),
  body('scanLocation.accessPoint').notEmpty().withMessage('Access point is required'),
  body('scanLocation.accessType').optional().isIn(['physical_entry', 'facility_access', 'system_access', 'gate_access', 'building_access']).withMessage('Invalid access type')
];

const verifyManualAccessValidation = [
  body('accessCode').isLength({ min: 8, max: 20 }).withMessage('Access code must be 8-20 characters'),
  body('accessPoint').notEmpty().withMessage('Access point is required'),
  body('accessType').optional().isIn(['physical_entry', 'facility_access', 'system_access', 'gate_access', 'building_access']).withMessage('Invalid access type')
];

const recordExitValidation = [
  body().custom((body) => {
    if (!body.sessionId && !body.accessLogId) {
      throw new Error('Either sessionId or accessLogId is required');
    }
    return true;
  })
];

const revokeQRValidation = [
  param('requestId').isInt().withMessage('Valid request ID is required'),
  body('reason').optional().isLength({ max: 500 }).withMessage('Reason must be less than 500 characters')
];

const emergencyRevokeValidation = [
  param('requestId').isInt().withMessage('Valid request ID is required'),
  body('reason').notEmpty().isLength({ max: 500 }).withMessage('Reason is required and must be less than 500 characters')
];

const verifyQRCodeValidation = [
  body('qrData').notEmpty().withMessage('QR data is required')
];

const generateVerificationQRValidation = [
  body('accessPoint').notEmpty().withMessage('Access point is required'),
  body('accessType').optional().isIn(['physical_entry', 'facility_access', 'system_access', 'gate_access', 'building_access']).withMessage('Invalid access type'),
  body('validFor').optional().isInt({ min: 1, max: 168 }).withMessage('Valid for must be between 1 and 168 hours')
];

module.exports = {
  AccessController: new AccessController(),
  generateRequestQRValidation,
  processQRScanValidation,
  verifyManualAccessValidation,
  recordExitValidation,
  revokeQRValidation,
  emergencyRevokeValidation,
  verifyQRCodeValidation,
  generateVerificationQRValidation
};
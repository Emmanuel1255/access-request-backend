// src/routes/access.routes.js
const express = require('express');
const {
  AccessController,
  generateRequestQRValidation,
  processQRScanValidation,
  verifyManualAccessValidation,
  recordExitValidation,
  revokeQRValidation,
  emergencyRevokeValidation,
  verifyQRCodeValidation,
  generateVerificationQRValidation
} = require('../controllers/access.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { requireAdmin, requireManager, requireApprover } = require('../middleware/rbac.middleware');
const { param } = require('express-validator');

const router = express.Router();

// All routes require authentication
router.use(authenticateToken);

// QR Code Management Routes
router.post('/qr/generate/:requestId', 
  generateRequestQRValidation, 
  AccessController.generateRequestQR
);

router.get('/qr/images/:filename', 
  AccessController.getQRCodeImage
);

router.post('/qr/verify', 
  verifyQRCodeValidation, 
  AccessController.verifyQRCode
);

router.post('/qr/verification/generate', 
  requireManager,
  generateVerificationQRValidation, 
  AccessController.generateVerificationQR
);

router.post('/qr/revoke/:requestId', 
  revokeQRValidation, 
  AccessController.revokeQRCode
);

router.post('/qr/cleanup', 
  requireAdmin,
  AccessController.cleanupExpiredQRCodes
);

// Access Control Routes
router.post('/scan', 
  processQRScanValidation, 
  AccessController.processQRScan
);

router.post('/manual-verify', 
  verifyManualAccessValidation, 
  AccessController.verifyManualAccess
);

router.post('/exit', 
  recordExitValidation, 
  AccessController.recordExit
);

// Access Monitoring Routes
router.get('/sessions/active', 
  AccessController.getActiveSessions
);

router.get('/history', 
  AccessController.getAccessHistory
);

router.get('/statistics', 
  requireManager,
  AccessController.getAccessStatistics
);

// Request-specific Access Routes
router.get('/requests/:requestId/permissions', 
  [param('requestId').isInt().withMessage('Valid request ID is required')],
  AccessController.getRequestAccessPermissions
);

// Emergency Routes
router.post('/emergency/revoke/:requestId', 
  requireAdmin,
  emergencyRevokeValidation, 
  AccessController.emergencyRevokeAccess
);

// Configuration Routes
router.get('/facilities', 
  AccessController.getFacilities
);

router.get('/types', 
  AccessController.getAccessTypes
);

// Export Routes
router.get('/export/logs', 
  requireManager,
  AccessController.exportAccessLogs
);

// Guard Interface Routes
router.get('/guard/dashboard', 
  AccessController.getGuardDashboard
);

module.exports = router;
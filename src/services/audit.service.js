// src/services/audit.service.js
const logger = require('../utils/logger');

class AuditService {
  async log(userId, action, entityType, entityId, details = {}, ipAddress = null, userAgent = null) {
    try {
      // For now, just log to file
      // In Sprint 5, we'll implement database audit logging
      const auditEntry = {
        userId,
        action,
        entityType,
        entityId,
        details,
        ipAddress,
        userAgent,
        timestamp: new Date().toISOString(),
      };

      logger.info('Audit log:', auditEntry);

      // TODO: Save to database in Sprint 5
      return { success: true };
    } catch (error) {
      logger.error('Audit logging failed:', error);
      return { success: false, error: error.message };
    }
  }
}

module.exports = new AuditService();
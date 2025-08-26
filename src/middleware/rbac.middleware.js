// src/middleware/rbac.middleware.js
const { ResponseHelper } = require('../utils/helpers');
const { USER_ROLES } = require('../utils/constants');

/**
 * Check if user has required role
 */
const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return ResponseHelper.unauthorized(res, 'Authentication required');
    }

    if (!allowedRoles.includes(req.user.role)) {
      return ResponseHelper.forbidden(res, 'Insufficient permissions');
    }

    next();
  };
};

/**
 * Check if user is admin
 */
const requireAdmin = requireRole(USER_ROLES.ADMIN);

/**
 * Check if user is manager or above
 */
const requireManager = requireRole(USER_ROLES.ADMIN, USER_ROLES.MANAGER);

/**
 * Check if user is approver or above
 */
const requireApprover = requireRole(USER_ROLES.ADMIN, USER_ROLES.MANAGER, USER_ROLES.APPROVER);

/**
 * Check if user can access resource (own resource or admin)
 */
const requireOwnershipOrAdmin = (userIdParam = 'userId') => {
  return (req, res, next) => {
    if (!req.user) {
      return ResponseHelper.unauthorized(res, 'Authentication required');
    }

    const requestedUserId = parseInt(req.params[userIdParam]);
    const currentUserId = req.user.id;
    const isAdmin = req.user.role === USER_ROLES.ADMIN;

    if (requestedUserId === currentUserId || isAdmin) {
      next();
    } else {
      return ResponseHelper.forbidden(res, 'Access denied');
    }
  };
};

module.exports = {
  requireRole,
  requireAdmin,
  requireManager,
  requireApprover,
  requireOwnershipOrAdmin,
};
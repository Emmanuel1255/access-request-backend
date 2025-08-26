// src/middleware/auth.middleware.js
const jwt = require('jsonwebtoken');
const { User } = require('../models');
const { ResponseHelper } = require('../utils/helpers');
const config = require('../config/environment');
const logger = require('../utils/logger');

/**
 * JWT Authentication Middleware
 */
const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) {
      return ResponseHelper.unauthorized(res, 'Access token required');
    }

    const decoded = jwt.verify(token, config.jwt.secret);
    
    // Get fresh user data
    const user = await User.findByPk(decoded.id);
    if (!user || !user.isActive) {
      return ResponseHelper.unauthorized(res, 'User not found or inactive');
    }

    req.user = user;
    next();
  } catch (error) {
    logger.error('Authentication error:', error);
    return ResponseHelper.unauthorized(res, 'Invalid or expired token');
  }
};

/**
 * Optional authentication - doesn't fail if no token
 */
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(' ')[1];

    if (token) {
      const decoded = jwt.verify(token, config.jwt.secret);
      const user = await User.findByPk(decoded.id);
      if (user && user.isActive) {
        req.user = user;
      }
    }
    
    next();
  } catch (error) {
    // Continue without user for optional auth
    next();
  }
};

module.exports = {
  authenticateToken,
  optionalAuth,
};
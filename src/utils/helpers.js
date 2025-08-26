// src/utils/helpers.js
const logger = require('./logger');

/**
 * Standard API response helper
 */
class ResponseHelper {
  static success(res, data, message = 'Success', statusCode = 200) {
    return res.status(statusCode).json({
      success: true,
      message,
      data,
      timestamp: new Date().toISOString(),
    });
  }

  static error(res, message = 'Internal server error', statusCode = 500, details = null) {
    const response = {
      success: false,
      message,
      timestamp: new Date().toISOString(),
    };

    if (details && process.env.NODE_ENV === 'development') {
      response.details = details;
    }

    logger.error(`API Error (${statusCode}): ${message}`, details);
    return res.status(statusCode).json(response);
  }

  static validationError(res, errors) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors,
      timestamp: new Date().toISOString(),
    });
  }

  static unauthorized(res, message = 'Unauthorized') {
    return res.status(401).json({
      success: false,
      message,
      timestamp: new Date().toISOString(),
    });
  }

  static forbidden(res, message = 'Forbidden') {
    return res.status(403).json({
      success: false,
      message,
      timestamp: new Date().toISOString(),
    });
  }

  static notFound(res, message = 'Resource not found') {
    return res.status(404).json({
      success: false,
      message,
      timestamp: new Date().toISOString(),
    });
  }
}

/**
 * Async wrapper for route handlers
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

/**
 * Generate random string
 */
const generateRandomString = (length = 32) => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

/**
 * Clean phone number for SMS
 */
const cleanPhoneNumber = (phoneNumber) => {
  if (!phoneNumber) return null;
  
  let cleaned = phoneNumber.replace(/\D/g, '');
  
  // Add Sierra Leone country code if needed
  if (cleaned.length === 8) {
    cleaned = '232' + cleaned;
  } else if (cleaned.length === 11 && cleaned.startsWith('232')) {
    // Already has country code
  } else if (cleaned.startsWith('0')) {
    cleaned = '232' + cleaned.substring(1);
  }
  
  return cleaned;
};

module.exports = {
  ResponseHelper,
  asyncHandler,
  generateRandomString,
  cleanPhoneNumber,
};
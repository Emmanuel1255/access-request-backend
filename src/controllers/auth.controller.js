// src/controllers/auth.controller.js
const AuthService = require('../services/auth.service');
const ADService = require('../services/ad.service');
const { ResponseHelper, asyncHandler } = require('../utils/helpers');
const { body, validationResult } = require('express-validator');
const logger = require('../utils/logger');

class AuthController {
  /**
   * AD Login endpoint
   */
  loginAD = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { username, password } = req.body;
    const ipAddress = req.ip || req.connection.remoteAddress;
    const userAgent = req.get('User-Agent');

    const result = await AuthService.loginAD(username, password, ipAddress, userAgent);

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 401);
    }

    return ResponseHelper.success(res, {
      requiresOTP: result.requiresOTP,
      userId: result.userId,
      contactInfo: result.contactInfo,
      message: result.message
    }, result.message);
  });

  /**
   * Local Login endpoint (for future local users)
   */
  loginLocal = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { email, password } = req.body;
    const ipAddress = req.ip || req.connection.remoteAddress;
    const userAgent = req.get('User-Agent');

    const result = await AuthService.loginLocal(email, password, ipAddress, userAgent);

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 401);
    }

    return ResponseHelper.success(res, {
      requiresOTP: result.requiresOTP,
      userId: result.userId,
      contactInfo: result.contactInfo,
      message: result.message
    }, result.message);
  });

  /**
   * Verify OTP and complete login
   */
  verifyOTP = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { userId, otp } = req.body;
    const ipAddress = req.ip || req.connection.remoteAddress;
    const userAgent = req.get('User-Agent');

    const result = await AuthService.verifyLoginOTP(userId, otp, ipAddress, userAgent);

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    return ResponseHelper.success(res, {
      user: result.user,
      tokens: result.tokens
    }, result.message);
  });

  /**
   * Refresh JWT token
   */
  refreshToken = asyncHandler(async (req, res) => {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return ResponseHelper.error(res, 'Refresh token required', 400);
    }

    const result = await AuthService.refreshToken(refreshToken);

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 401);
    }

    return ResponseHelper.success(res, result.tokens, 'Token refreshed successfully');
  });

  /**
   * Logout user
   */
  logout = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const ipAddress = req.ip || req.connection.remoteAddress;
    const userAgent = req.get('User-Agent');

    const result = await AuthService.logout(userId, ipAddress, userAgent);

    return ResponseHelper.success(res, null, result.message);
  });

  /**
   * Get current user info
   */
  getCurrentUser = asyncHandler(async (req, res) => {
    const user = {
      id: req.user.id,
      username: req.user.username,
      email: req.user.email,
      role: req.user.role,
      authType: req.user.authType,
      phoneNumber: req.user.phoneNumber,
      companyName: req.user.companyName,
      contactPerson: req.user.contactPerson,
      vendorCode: req.user.vendorCode,
      isActive: req.user.isActive,
      emailVerified: req.user.emailVerified,
      avatarUrl: req.user.avatarUrl,
      signatureUrl: req.user.signatureUrl,
      lastLogin: req.user.lastLogin,
      createdAt: req.user.createdAt,
      isApproval: req.user.isApproval(),
    };

    return ResponseHelper.success(res, user, 'User information retrieved');
  });

  /**
   * Initiate password reset (for local users)
   */
  initiatePasswordReset = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { email } = req.body;
    const ipAddress = req.ip || req.connection.remoteAddress;
    const userAgent = req.get('User-Agent');

    const result = await AuthService.initiatePasswordReset(email, ipAddress, userAgent);

    return ResponseHelper.success(res, null, result.message);
  });

  /**
   * Reset password with OTP
   */
  resetPassword = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { email, otp, newPassword } = req.body;
    const ipAddress = req.ip || req.connection.remoteAddress;
    const userAgent = req.get('User-Agent');

    const result = await AuthService.resetPassword(email, otp, newPassword, ipAddress, userAgent);

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    return ResponseHelper.success(res, null, result.message);
  });

  /**
   * Test AD connection (admin only)
   */
  testADConnection = asyncHandler(async (req, res) => {
    const result = await ADService.testConnection();
    
    return ResponseHelper.success(res, {
      connected: result.success,
      error: result.error || null,
      config: {
        url: ADService.config.url,
        domain: ADService.config.domain,
        baseDN: ADService.config.baseDN
      }
    }, 'AD connection test completed');
  });
}

// Validation rules
const loginValidation = [
  body('username').notEmpty().withMessage('Username is required'),
  body('password').notEmpty().withMessage('Password is required'),
];

const otpValidation = [
  body('userId').isInt().withMessage('Valid user ID is required'),
  body('otp').isLength({ min: 6, max: 6 }).withMessage('OTP must be 6 digits'),
];

const emailValidation = [
  body('email').isEmail().withMessage('Valid email is required'),
];

const passwordResetValidation = [
  body('email').isEmail().withMessage('Valid email is required'),
  body('otp').isLength({ min: 6, max: 6 }).withMessage('OTP must be 6 digits'),
  body('newPassword').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
];

module.exports = {
  AuthController: new AuthController(),
  loginValidation,
  otpValidation,
  emailValidation,
  passwordResetValidation,
};
// src/services/auth.service.js
const jwt = require('jsonwebtoken');
const { User } = require('../models');
const ADService = require('./ad.service');
const OTPService = require('./otp.service');
const AuditService = require('./audit.service');
const logger = require('../utils/logger');
const config = require('../config/environment');
const { Op } = require('sequelize');

class AuthService {
  generateTokens(user) {
    const payload = {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      authType: user.authType,
    };

    const accessToken = jwt.sign(payload, config.jwt.secret, {
      expiresIn: config.jwt.expiresIn,
    });

    const refreshToken = jwt.sign(
      { id: user.id },
      config.jwt.refreshSecret,
      { expiresIn: config.jwt.refreshExpiresIn }
    );

    return { accessToken, refreshToken };
  }

  verifyToken(token, isRefresh = false) {
    try {
      const secret = isRefresh ? config.jwt.refreshSecret : config.jwt.secret;
      return jwt.verify(token, secret);
    } catch (error) {
      throw new Error('Invalid token');
    }
  }

  /**
   * MODIFIED: AD login with local user validation
   * Based on your existing loginAD method
   */
  async loginAD(username, password, ipAddress, userAgent) {
    try {
      logger.info(`AD login attempt for user: ${username}`);

      const cleanUsername = username.includes('@') ? username.split('@')[0] : username;
      const emailAddress = username.includes('@') ? username : `${username}@africell.sl`;

      // Validate domain
      if (!ADService.validateDomain(emailAddress)) {
        return { 
          success: false, 
          error: 'Invalid domain for AD authentication',
          code: 'INVALID_DOMAIN' 
        };
      }

      // STEP 1: Authenticate with Active Directory (includes local user check)
      const adResult = await ADService.authenticateUser(username, password);
      if (!adResult.success) {
        await AuditService.log(null, 'ad_login_failed', 'auth', null, {
          reason: adResult.error,
          username: username
        }, ipAddress, userAgent);
        
        return { 
          success: false, 
          error: adResult.error,
          code: 'AD_AUTH_FAILED' 
        };
      }

      logger.info(`AD authentication successful for ${username}`);
      const user = adResult.localUser;

      // STEP 2: Check if account is locked
      if (user.isAccountLocked()) {
        await AuditService.log(user.id, 'login_failed', 'auth', user.id, {
          reason: 'account_locked',
        }, ipAddress, userAgent);
        
        return { 
          success: false, 
          error: 'Account is locked. Please contact administrator.',
          code: 'ACCOUNT_LOCKED' 
        };
      }

      // STEP 3: Update user's last activity
      await user.update({
        lastLogin: new Date(),
        loginAttempts: 0,
        lockedUntil: null
      });
      logger.info(`Updated existing AD user: ${user.username}`);

      // STEP 4: Send OTP for additional security (your existing flow)
      const contactInfo = user.phoneNumber || user.email;
      const otpResult = await OTPService.sendOTP(user.id, contactInfo, 'login');

      if (!otpResult.success) {
        logger.error(`Failed to send OTP to ${contactInfo} for user ${user.username}`);
        return { 
          success: false, 
          error: 'Failed to send OTP',
          code: 'OTP_SEND_FAILED' 
        };
      }

      await AuditService.log(user.id, 'ad_otp_sent', 'auth', user.id, {
        type: 'login',
        method: 'sms',
      }, ipAddress, userAgent);

      logger.info(`AD login process successful for ${user.username}, OTP sent to ${contactInfo}`);

      return {
        success: true,
        message: 'AD authentication successful. OTP sent.',
        code: 'OTP_SENT',
        requiresOTP: true,
        userId: user.id,
        contactInfo,
      };

    } catch (error) {
      logger.error('AD login error:', error);
      
      await AuditService.log(null, 'ad_login_error', 'auth', null, {
        username: username,
        error: error.message,
        stack: error.stack
      }, ipAddress, userAgent);

      return { 
        success: false, 
        error: 'AD login service error',
        code: 'SERVICE_ERROR' 
      };
    }
  }

  /**
   * Local login (keeping your existing implementation)
   */
  async loginLocal(email, password, ipAddress, userAgent) {
    try {
      const user = await User.findOne({ 
        where: { email, authType: 'local', isActive: true } 
      });

      if (!user) {
        await AuditService.log(null, 'login_failed', 'auth', null, {
          reason: 'user_not_found',
          email,
        }, ipAddress, userAgent);
        
        return { 
          success: false, 
          error: 'Invalid credentials',
          code: 'INVALID_CREDENTIALS' 
        };
      }

      // Check if account is locked
      if (user.isAccountLocked()) {
        await AuditService.log(user.id, 'login_failed', 'auth', user.id, {
          reason: 'account_locked',
        }, ipAddress, userAgent);
        
        return { 
          success: false, 
          error: 'Account is locked. Please try again later.',
          code: 'ACCOUNT_LOCKED' 
        };
      }

      // Since all users require OTP, send OTP instead of immediate login
      const contactInfo = user.phoneNumber || user.email;
      const otpResult = await OTPService.sendOTP(user.id, contactInfo, 'login');

      if (!otpResult.success) {
        return { 
          success: false, 
          error: 'Failed to send OTP',
          code: 'OTP_SEND_FAILED' 
        };
      }

      await AuditService.log(user.id, 'otp_sent', 'auth', user.id, {
        type: 'login',
        method: 'sms',
      }, ipAddress, userAgent);

      return {
        success: true,
        message: 'OTP sent successfully',
        code: 'OTP_SENT',
        requiresOTP: true,
        userId: user.id,
        contactInfo,
      };
    } catch (error) {
      logger.error('Local login error:', error);
      return { 
        success: false, 
        error: 'Login service error',
        code: 'SERVICE_ERROR' 
      };
    }
  }

  /**
   * OTP verification (your existing implementation)
   */
  async verifyLoginOTP(userId, otp, ipAddress, userAgent) {
    try {
      const user = await User.findByPk(userId);
      if (!user) {
        return { 
          success: false, 
          error: 'User not found',
          code: 'USER_NOT_FOUND' 
        };
      }

      const otpResult = await OTPService.verifyOTP(
        userId, 
        user.email, 
        otp, 
        'login'
      );

      if (!otpResult.success) {
        await AuditService.log(userId, 'otp_verification_failed', 'auth', userId, {
          reason: otpResult.error,
          code: otpResult.code,
        }, ipAddress, userAgent);
        
        return otpResult;
      }

      // Generate tokens
      const tokens = this.generateTokens(user);

      // Reset login attempts and update last login
      await user.resetLoginAttempts();

      await AuditService.log(user.id, 'login_success', 'auth', user.id, {
        authType: user.authType,
        role: user.role,
      }, ipAddress, userAgent);

      return {
        success: true,
        message: 'Login successful',
        code: 'LOGIN_SUCCESS',
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          role: user.role,
          authType: user.authType,
          isApproval: user.isApproval(),
        },
        tokens,
      };
    } catch (error) {
      logger.error('OTP verification error:', error);
      return { 
        success: false, 
        error: 'OTP verification service error',
        code: 'SERVICE_ERROR' 
      };
    }
  }

  async refreshToken(refreshToken) {
    try {
      const decoded = this.verifyToken(refreshToken, true);
      const user = await User.findByPk(decoded.id);

      if (!user || !user.isActive) {
        throw new Error('User not found or inactive');
      }

      const tokens = this.generateTokens(user);
      return { success: true, tokens };
    } catch (error) {
      logger.error('Token refresh error:', error);
      return { success: false, error: 'Invalid refresh token' };
    }
  }

  async logout(userId, ipAddress, userAgent) {
    try {
      await AuditService.log(userId, 'logout', 'auth', userId, {}, ipAddress, userAgent);
      return { success: true, message: 'Logged out successfully' };
    } catch (error) {
      logger.error('Logout error:', error);
      return { success: false, error: 'Logout failed' };
    }
  }

  // Password reset methods (keeping your existing implementation)
  async initiatePasswordReset(email, ipAddress, userAgent) {
    try {
      const user = await User.findOne({ 
        where: { email, authType: 'local', isActive: true } 
      });

      if (!user) {
        return { 
          success: true, 
          message: 'If the email exists, a reset code has been sent.' 
        };
      }

      const otpResult = await OTPService.sendOTP(user.id, user.phoneNumber, 'reset');

      await AuditService.log(user.id, 'password_reset_requested', 'auth', user.id, {
        email,
      }, ipAddress, userAgent);

      return {
        success: true,
        message: 'Password reset code sent to your phone.',
      };
    } catch (error) {
      logger.error('Password reset initiation error:', error);
      return { 
        success: false, 
        error: 'Failed to initiate password reset' 
      };
    }
  }

  async resetPassword(email, otp, newPassword, ipAddress, userAgent) {
    try {
      const user = await User.findOne({ 
        where: { email, authType: 'local', isActive: true } 
      });

      if (!user) {
        return { 
          success: false, 
          error: 'Invalid reset request',
          code: 'INVALID_REQUEST' 
        };
      }

      const otpResult = await OTPService.verifyOTP(
        user.id, 
        email, 
        otp, 
        'reset'
      );

      if (!otpResult.success) {
        return otpResult;
      }

      // Update password (implement password hashing in User model)
      user.passwordHash = newPassword; // Will be hashed by model hook
      await user.save();

      user.loginAttempts = 0;
      user.lockedUntil = null;
      await user.save();

      await AuditService.log(user.id, 'password_reset_completed', 'auth', user.id, {
        email,
      }, ipAddress, userAgent);

      return {
        success: true,
        message: 'Password reset successfully.',
        code: 'PASSWORD_RESET_SUCCESS',
      };
    } catch (error) {
      logger.error('Password reset error:', error);
      return { 
        success: false, 
        error: 'Failed to reset password',
        code: 'SERVICE_ERROR' 
      };
    }
  }

  async getUserDetails(userId) {
    try {
      const user = await User.findByPk(userId);
      if (!user) {
        return { 
          success: false, 
          error: 'User not found',
          code: 'USER_NOT_FOUND' 
        };
      }
      return { 
        success: true, 
        user: user
      };
    } catch (error) {
      logger.error('User details error:', error);
      return { 
        success: false, 
        error: 'Failed to get user details',
        code: 'SERVICE_ERROR' 
      };
    }
  }
}

module.exports = new AuthService();
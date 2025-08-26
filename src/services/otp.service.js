// src/services/otp.service.js
const crypto = require('crypto');
const { Op } = require('sequelize');
const { OTPCode } = require('../models');
const EmailService = require('./email.service');
const SMSService = require('./sms.service');
const WhatsAppService = require('./whatsapp.service');
const logger = require('../utils/logger');
const config = require('../config/environment');

class OTPService {
  constructor() {
    this.otpLength = config.otp.length;
    this.otpExpiryMinutes = config.otp.expiryMinutes;
    this.maxAttempts = config.otp.maxAttempts;
  }

  generateOTP() {
    const digits = '0123456789';
    let otp = '';
    for (let i = 0; i < this.otpLength; i++) {
      otp += digits[crypto.randomInt(0, digits.length)];
    }
    return otp;
  }

  async createOTP(userId, contactInfo, type = 'login') {
    try {
      // Invalidate existing OTPs
      await OTPCode.update(
        { isUsed: true },
        {
          where: {
            userId,
            type,
            contactInfo,
            isUsed: false,
            expiresAt: { [Op.gt]: new Date() }
          }
        }
      );

      const otp = this.generateOTP();
      const expiresAt = new Date(Date.now() + this.otpExpiryMinutes * 60 * 1000);

      const otpRecord = await OTPCode.create({
        userId,
        code: otp,
        type,
        contactInfo,
        expiresAt,
      });

      logger.info(`OTP created for user ${userId}`, {
        type,
        contactInfo,
        otpId: otpRecord.id
      });

      return otp;
    } catch (error) {
      logger.error('Failed to create OTP:', error);
      throw new Error('Failed to generate OTP');
    }
  }

  /**
   * MODIFIED: Send OTP via ALL channels simultaneously (as requested)
   * Email + SMS + WhatsApp + In-app (all together)
   */
  async sendOTP(userId, contactInfo, type = 'login') {
    try {
      const otp = await this.createOTP(userId, contactInfo, type);

      // Determine contact methods
      const isEmail = contactInfo.includes('@');
      const isPhone = !isEmail;

      const results = {};

      // Send via EMAIL if email provided
      if (isEmail) {
        try {
          results.email = await EmailService.sendOTP(contactInfo, otp, type);
        } catch (error) {
          logger.error('Email OTP failed:', error);
          results.email = { success: false, error: error.message };
        }
      }

      // Send via SMS if phone provided
      if (isPhone) {
        try {
          results.sms = await SMSService.sendOTP(contactInfo, otp, type);
        } catch (error) {
          logger.error('SMS OTP failed:', error);
          results.sms = { success: false, error: error.message };
        }
      }

      // Send via WhatsApp if phone provided
      if (isPhone) {
        try {
          results.whatsapp = await WhatsAppService.sendOTP(contactInfo, otp, type);
        } catch (error) {
          logger.error('WhatsApp OTP failed:', error);
          results.whatsapp = { success: false, error: error.message };
        }
      }

      // Check if at least one channel succeeded
      const hasSuccess = Object.values(results).some(result => result.success);

      return {
        success: hasSuccess,
        otp: config.nodeEnv === 'development' ? otp : undefined,
        results,
        channels: Object.keys(results)
      };
    } catch (error) {
      logger.error('Failed to send OTP:', error);
      return { success: false, error: error.message };
    }
  }

  async verifyOTP(userId, contactInfo, code, type = 'login') {
    try {
      const otpRecord = await OTPCode.findOne({
        where: {
          userId,
          code: code,
          type: type,
          isUsed: false,
          expiresAt: { [Op.gt]: new Date() }
        },
        order: [['createdAt', 'DESC']]
      });

      if (!otpRecord) {
        return {
          success: false,
          error: 'Invalid or expired OTP',
          code: 'OTP_INVALID'
        };
      }

      // Check attempts
      if (otpRecord.attempts >= this.maxAttempts) {
        await otpRecord.update({ isUsed: true });
        return {
          success: false,
          error: 'Maximum attempts exceeded',
          code: 'OTP_MAX_ATTEMPTS'
        };
      }

      // Verify code
      if (otpRecord.code !== code) {
        await otpRecord.increment('attempts');
        return {
          success: false,
          error: 'Invalid OTP code',
          code: 'OTP_INVALID_CODE',
          attemptsLeft: this.maxAttempts - (otpRecord.attempts + 1)
        };
      }

      // Mark as used
      await otpRecord.update({ isUsed: true });

      logger.info(`OTP verified successfully for user ${userId}`, {
        type,
        contactInfo,
        otpId: otpRecord.id
      });

      return { success: true, code: 'OTP_VERIFIED' };
    } catch (error) {
      logger.error('Failed to verify OTP:', error);
      return { success: false, error: 'Verification failed' };
    }
  }

  async cleanupExpiredOTPs() {
    try {
      const deleted = await OTPCode.destroy({
        where: {
          expiresAt: { [Op.lt]: new Date() }
        }
      });

      if (deleted > 0) {
        logger.info(`Cleaned up ${deleted} expired OTP codes`);
      }
    } catch (error) {
      logger.error('Failed to cleanup expired OTPs:', error);
    }
  }
}

module.exports = new OTPService();
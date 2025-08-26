// src/services/sms.service.js (Enhanced for Sprint 4 Week 1)
const axios = require('axios');
const logger = require('../utils/logger');
const { cleanPhoneNumber } = require('../utils/helpers');

class SMSService {
  constructor() {
    this.config = {
      baseUrl: process.env.SMS_BASE_URL,
      systemid: process.env.SMS_SYSTEM_ID,
      password: process.env.SMS_PASSWORD,
      originator: process.env.SMS_ORIGINATOR || 'AfriAccess',
      encoding: process.env.SMS_ENCODING,
      ston: process.env.SMS_STON,
      snpi: process.env.SMS_SNPI,
      dton: process.env.SMS_DTON,
      registered_delivery: process.env.SMS_REGISTERED_DELIVERY,
    };
  }

  /**
   * Send OTP SMS (existing method)
   */
  async sendOTP(phoneNumber, otp, type = 'login') {
    try {
      const cleanPhone = cleanPhoneNumber(phoneNumber);
      const message = `Your AfriAccess ${type} code: ${otp}. Valid for 5 minutes. Do not share this code.`;
      
      return await this.sendSMS(cleanPhone, message);
    } catch (error) {
      logger.error('Failed to send OTP SMS:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Send notification SMS (new method for unified notifications)
   */
  async sendNotificationSMS(phoneNumber, message, notification = null) {
    try {
      const cleanPhone = cleanPhoneNumber(phoneNumber);
      
      // Add priority prefix for urgent notifications
      let finalMessage = message;
      if (notification && ['urgent', 'critical'].includes(notification.priority)) {
        finalMessage = `[URGENT] ${message}`;
      }

      // Truncate message if too long (SMS limit is typically 160 characters)
      if (finalMessage.length > 160) {
        finalMessage = finalMessage.substring(0, 157) + '...';
      }

      const result = await this.sendSMS(cleanPhone, finalMessage);

      if (result.success) {
        logger.info(`Notification SMS sent to ${cleanPhone}: ${finalMessage.substring(0, 50)}...`);
      }

      return {
        ...result,
        recipient: cleanPhone,
        messageLength: finalMessage.length
      };

    } catch (error) {
      logger.error(`Failed to send notification SMS to ${phoneNumber}:`, error);
      return { 
        success: false, 
        error: error.message,
        recipient: phoneNumber 
      };
    }
  }

  /**
   * Core SMS sending method
   */
  async sendSMS(phoneNumber, message) {
    try {
      // Development mode - log instead of sending
      // if (process.env.NODE_ENV === 'development') {
      //   logger.info(`SMS (DEV): ${message} to ${phoneNumber}`);
      //   return { 
      //     success: true, 
      //     recipient: phoneNumber,
      //     messageId: `dev-${Date.now()}`,
      //     development: true
      //   };
      // }

      // Production SMS sending
      const smsUrl = `${this.config.baseUrl}?` +
        `systemid=${this.config.systemid}&` +
        `password=${this.config.password}&` +
        `Originator=${this.config.originator}&` +
        `dest_addr=${phoneNumber}&` +
        `msg_text=${encodeURIComponent(message)}&` +
        `encoding=${this.config.encoding}&` +
        `ston=${this.config.ston}&` +
        `snpi=${this.config.snpi}&` +
        `dton=${this.config.dton}&` +
        `registered_delivery=${this.config.registered_delivery}`;

      console.log("smsUrl",smsUrl);

      const response = await axios.get(smsUrl, { timeout: 10000 });

      logger.info(`SMS OTP sent to ${phoneNumber} ${message}`);
      return { success: true, response: response.data, recipient: phoneNumber };
    } catch (error) {
      logger.error('Failed to send SMS OTP:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Send bulk SMS notifications
   */
  async sendBulkSMS(notifications) {
    const results = [];
    const batchSize = 5; // Send in smaller batches for SMS

    for (let i = 0; i < notifications.length; i += batchSize) {
      const batch = notifications.slice(i, i + batchSize);
      
      const batchPromises = batch.map(async (notification) => {
        try {
          const result = await this.sendNotificationSMS(
            notification.phoneNumber,
            notification.message,
            notification.notificationData
          );
          
          return {
            phoneNumber: notification.phoneNumber,
            ...result
          };
        } catch (error) {
          return {
            phoneNumber: notification.phoneNumber,
            success: false,
            error: error.message
          };
        }
      });

      const batchResults = await Promise.allSettled(batchPromises);
      results.push(...batchResults.map(result => 
        result.status === 'fulfilled' ? result.value : result.reason
      ));

      // Delay between batches to respect rate limits
      if (i + batchSize < notifications.length) {
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }

    const successful = results.filter(r => r.success).length;
    const failed = results.length - successful;

    logger.info(`Bulk SMS sending completed: ${successful} successful, ${failed} failed`);

    return {
      success: failed === 0,
      total: results.length,
      successful,
      failed,
      results
    };
  }

  /**
   * Send request-related SMS notifications
   */
  async sendRequestNotification(type, phoneNumber, requestData, templateVariables = {}) {
    try {
      const templates = this.getRequestSMSTemplates();
      const template = templates[type];
      
      if (!template) {
        throw new Error(`SMS template not found for type: ${type}`);
      }

      const variables = {
        ...templateVariables,
        request_number: requestData.requestNumber,
        request_title: requestData.title,
        system_name: 'AfriAccess'
      };

      const message = this.replaceVariables(template, variables);

      return await this.sendNotificationSMS(phoneNumber, message);

    } catch (error) {
      logger.error(`Failed to send ${type} SMS to ${phoneNumber}:`, error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get predefined SMS templates for requests
   */
  getRequestSMSTemplates() {
    return {
      request_submitted: 'AfriAccess: Your request {{request_number}} has been submitted for approval. You will be notified of updates.',
      
      approval_required: 'AfriAccess: Request {{request_number}} requires your approval. Please review: {{request_url}}',
      
      request_approved: 'AfriAccess: Great news! Your request {{request_number}} has been approved.',
      
      request_rejected: 'AfriAccess: Your request {{request_number}} has been rejected. Please check the system for details.',
      
      request_delegated: 'AfriAccess: Request {{request_number}} has been delegated to you for approval. Please review.',
      
      deadline_approaching: 'AfriAccess: REMINDER - Request {{request_number}} deadline approaching. Due: {{due_date}}',
      
      overdue: 'AfriAccess: URGENT - Request {{request_number}} is overdue. Please take immediate action.',
      
      comment_added: 'AfriAccess: New comment added to your request {{request_number}}. Check the system for details.'
    };
  }

  /**
   * Replace template variables with actual values
   */
  replaceVariables(template, variables) {
    if (!template) return template;
    
    return template.replace(/\{\{(\w+)\}\}/g, (match, variable) => {
      return variables[variable] !== undefined ? variables[variable] : match;
    });
  }

  /**
   * Parse SMS provider response
   */
  parseResponse(response) {
    // This depends on your SMS provider's response format
    // Common patterns:
    if (typeof response === 'string') {
      // Check for success indicators
      const successPatterns = [
        /success/i,
        /sent/i,
        /delivered/i,
        /^ok/i,
        /status.*ok/i
      ];
      
      return successPatterns.some(pattern => pattern.test(response));
    }
    
    if (typeof response === 'object') {
      return response.status === 'success' || 
             response.code === '200' || 
             response.result === 'OK';
    }
    
    // Default to success if we can't parse
    return true;
  }

  /**
   * Extract message ID from response
   */
  extractMessageId(response) {
    if (typeof response === 'string') {
      // Try to extract ID patterns like "ID:12345" or "MessageId=67890"
      const idMatch = response.match(/(?:id|messageid)[:\s=](\w+)/i);
      return idMatch ? idMatch[1] : null;
    }
    
    if (typeof response === 'object') {
      return response.messageId || response.id || response.reference || null;
    }
    
    return null;
  }

  /**
   * Validate SMS configuration
   */
  validateConfiguration() {
    const required = ['baseUrl', 'systemid', 'password'];
    const missing = required.filter(key => !this.config[key]);
    
    if (missing.length > 0) {
      logger.error(`SMS configuration missing: ${missing.join(', ')}`);
      return { 
        success: false, 
        error: `Missing configuration: ${missing.join(', ')}` 
      };
    }
    
    logger.info('SMS configuration validated successfully');
    return { success: true };
  }

  /**
   * Get SMS delivery statistics
   */
  async getDeliveryStats() {
    // This would typically query your SMS provider's API for delivery reports
    // For now, return mock stats
    return {
      sent: 0,
      delivered: 0,
      failed: 0,
      pending: 0
    };
  }

  /**
   * Check SMS balance (if supported by provider)
   */
  async checkBalance() {
    try {
      // This would be implemented based on your SMS provider's API
      // For now, return a mock response
      return {
        success: true,
        balance: 1000,
        currency: 'USD'
      };
    } catch (error) {
      logger.error('Failed to check SMS balance:', error);
      return { 
        success: false, 
        error: error.message 
      };
    }
  }

  /**
   * Format phone number for SMS sending
   */
  formatPhoneNumber(phoneNumber) {
    return cleanPhoneNumber(phoneNumber);
  }

  /**
   * Validate phone number format
   */
  isValidPhoneNumber(phoneNumber) {
    const cleaned = cleanPhoneNumber(phoneNumber);
    // Sierra Leone numbers: +232 followed by 8 digits
    return /^232\d{8}$/.test(cleaned);
  }

  /**
   * Estimate SMS cost
   */
  estimateCost(message, phoneNumber) {
    const messageLength = message.length;
    const segments = Math.ceil(messageLength / 160);
    
    // Basic cost calculation (adjust based on your provider)
    const costPerSegment = 0.05; // $0.05 per segment
    const totalCost = segments * costPerSegment;
    
    return {
      segments,
      costPerSegment,
      totalCost,
      currency: 'USD'
    };
  }
}

module.exports = new SMSService();
// src/services/whatsapp.service.js (Enhanced for Sprint 4 Week 1)
const axios = require('axios');
const logger = require('../utils/logger');
const { cleanPhoneNumber } = require('../utils/helpers');

class WhatsAppService {
  constructor() {
    this.config = {
      apiUrl: process.env.WHATSAPP_API_URL,
      token: process.env.WHATSAPP_TOKEN,
      from: process.env.WHATSAPP_FROM,
      webhookVerifyToken: process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN,
      businessAccountId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID
    };
    
    this.isConfigured = !!(this.config.apiUrl && this.config.token);
  }

  /**
   * Send OTP via WhatsApp (existing method)
   */
  async sendOTP(phoneNumber, otp, type = 'login') {
    try {
      const cleanPhone = cleanPhoneNumber(phoneNumber);
      const message = `🔐 Your AfriAccess ${type} code: *${otp}*\n\n✅ Valid for 5 minutes\n⚠️ Do not share this code with anyone\n\n_AfriAccess Request Approval System_`;
      
      return await this.sendMessage(cleanPhone, message);
    } catch (error) {
      logger.error('Failed to send WhatsApp OTP:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Send notification via WhatsApp (new method for unified notifications)
   */
  async sendNotificationWhatsApp(phoneNumber, message, notification = null) {
    try {
      const cleanPhone = cleanPhoneNumber(phoneNumber);
      
      // Format message with emojis and styling based on notification type
      let formattedMessage = this.formatNotificationMessage(message, notification);

      const result = await this.sendMessage(cleanPhone, formattedMessage);

      if (result.success) {
        logger.info(`WhatsApp notification sent to ${cleanPhone}: ${message.substring(0, 50)}...`);
      }

      return {
        ...result,
        recipient: cleanPhone,
        messageLength: formattedMessage.length
      };

    } catch (error) {
      logger.error(`Failed to send WhatsApp notification to ${phoneNumber}:`, error);
      return { 
        success: false, 
        error: error.message,
        recipient: phoneNumber 
      };
    }
  }

  /**
   * Core WhatsApp message sending method
   */
  async sendMessage(phoneNumber, message, messageType = 'text') {
    try {
      if (!this.isConfigured) {
        logger.warn('WhatsApp not configured, skipping message');
        return { 
          success: false, 
          error: 'WhatsApp not configured',
          recipient: phoneNumber 
        };
      }

      // Development mode - log instead of sending
      if (process.env.NODE_ENV === 'development') {
        logger.info(`WhatsApp (DEV): ${message} to ${phoneNumber}`);
        return { 
          success: true, 
          recipient: phoneNumber,
          messageId: `whatsapp-dev-${Date.now()}`,
          development: true
        };
      }

      // WhatsApp Business API format
      const payload = {
        messaging_product: 'whatsapp',
        to: phoneNumber,
        type: messageType,
        text: {
          body: message
        }
      };

      const response = await axios.post(
        `${this.config.apiUrl}/messages`,
        payload,
        {
          headers: {
            'Authorization': `Bearer ${this.config.token}`,
            'Content-Type': 'application/json'
          },
          timeout: 10000
        }
      );

      if (response.data.messages && response.data.messages[0]) {
        return {
          success: true,
          messageId: response.data.messages[0].id,
          recipient: phoneNumber,
          response: response.data
        };
      } else {
        throw new Error('Invalid response format from WhatsApp API');
      }

    } catch (error) {
      logger.error(`WhatsApp message failed to ${phoneNumber}:`, error);
      
      // Handle specific WhatsApp API errors
      let errorMessage = error.message;
      if (error.response?.data?.error) {
        errorMessage = error.response.data.error.message || error.response.data.error;
      }

      return { 
        success: false, 
        error: errorMessage,
        recipient: phoneNumber
      };
    }
  }

  /**
   * Send bulk WhatsApp notifications
   */
  async sendBulkWhatsApp(notifications) {
    const results = [];
    const batchSize = 3; // WhatsApp has stricter rate limits

    for (let i = 0; i < notifications.length; i += batchSize) {
      const batch = notifications.slice(i, i + batchSize);
      
      const batchPromises = batch.map(async (notification) => {
        try {
          const result = await this.sendNotificationWhatsApp(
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

      // Longer delay for WhatsApp to respect rate limits
      if (i + batchSize < notifications.length) {
        await new Promise(resolve => setTimeout(resolve, 3000));
      }
    }

    const successful = results.filter(r => r.success).length;
    const failed = results.length - successful;

    logger.info(`Bulk WhatsApp sending completed: ${successful} successful, ${failed} failed`);

    return {
      success: failed === 0,
      total: results.length,
      successful,
      failed,
      results
    };
  }

  /**
   * Send request-related WhatsApp notifications
   */
  async sendRequestNotification(type, phoneNumber, requestData, templateVariables = {}) {
    try {
      const templates = this.getRequestWhatsAppTemplates();
      const template = templates[type];
      
      if (!template) {
        throw new Error(`WhatsApp template not found for type: ${type}`);
      }

      const variables = {
        ...templateVariables,
        request_number: requestData.requestNumber,
        request_title: requestData.title,
        request_url: `${process.env.FRONTEND_URL}/requests/${requestData.id}`,
        system_name: 'AfriAccess'
      };

      const message = this.replaceVariables(template, variables);

      return await this.sendNotificationWhatsApp(phoneNumber, message);

    } catch (error) {
      logger.error(`Failed to send ${type} WhatsApp to ${phoneNumber}:`, error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Format notification message with emojis and styling
   */
  formatNotificationMessage(message, notification) {
    if (!notification) {
      return `📢 *AfriAccess Notification*\n\n${message}\n\n_AfriAccess Request Approval System_`;
    }

    const typeEmojis = {
      'request_submitted': '📝',
      'approval_required': '⏰',
      'request_approved': '✅',
      'request_rejected': '❌',
      'request_delegated': '👥',
      'request_cancelled': '🚫',
      'request_withdrawn': '↩️',
      'reminder': '🔔',
      'deadline_approaching': '⚠️',
      'overdue': '🚨',
      'comment_added': '💬',
      'system_announcement': '📢'
    };

    const priorityEmojis = {
      'low': '🟢',
      'normal': '🔵',
      'high': '🟡',
      'urgent': '🟠',
      'critical': '🔴'
    };

    const emoji = typeEmojis[notification.type] || '📢';
    const priorityEmoji = priorityEmojis[notification.priority] || '';
    
    let formattedMessage = `${emoji} *AfriAccess Notification*`;
    
    if (['urgent', 'critical'].includes(notification.priority)) {
      formattedMessage += ` ${priorityEmoji} *${notification.priority.toUpperCase()}*`;
    }
    
    formattedMessage += `\n\n${message}`;
    
    // Add quick action buttons for certain notification types
    if (['approval_required', 'deadline_approaching'].includes(notification.type)) {
      formattedMessage += `\n\n🔗 Quick Action: ${notification.getMetadata()?.actionUrl || '#'}`;
    }
    
    formattedMessage += `\n\n_AfriAccess Request Approval System_`;
    
    return formattedMessage;
  }

  /**
   * Get predefined WhatsApp templates for requests
   */
  getRequestWhatsAppTemplates() {
    return {
      request_submitted: `📝 *Request Submitted Successfully*

Your request has been submitted for approval:

🔢 *Number:* {{request_number}}
📋 *Title:* {{request_title}}
⏰ *Status:* Pending Approval

You'll receive updates as your request progresses through the approval process.

🔗 View Request: {{request_url}}`,

      approval_required: `⏰ *Approval Required*

A request needs your review and approval:

🔢 *Number:* {{request_number}}
📋 *Title:* {{request_title}}
👤 *Requester:* {{requester_name}}
🚩 *Priority:* {{priority}}

Please review this request at your earliest convenience.

🔗 Review Now: {{request_url}}`,

      request_approved: `✅ *Request Approved*

Great news! Your request has been approved:

🔢 *Number:* {{request_number}}
📋 *Title:* {{request_title}}
👤 *Approved by:* {{approver_name}}
📅 *Date:* {{approval_date}}

{{approval_comments}}

🔗 View Details: {{request_url}}`,

      request_rejected: `❌ *Request Rejected*

Your request has been rejected:

🔢 *Number:* {{request_number}}
📋 *Title:* {{request_title}}
👤 *Reviewed by:* {{approver_name}}
📅 *Date:* {{rejection_date}}

📝 *Reason:*
{{rejection_comments}}

For questions, please contact your supervisor or the approval team.

🔗 View Details: {{request_url}}`,

      request_delegated: `👥 *Approval Delegated*

A request approval has been delegated to you:

🔢 *Number:* {{request_number}}
📋 *Title:* {{request_title}}
👤 *Delegated by:* {{delegator_name}}
📝 *Reason:* {{delegation_reason}}

Please review and take action on this request.

🔗 Review Now: {{request_url}}`,

      deadline_approaching: `⚠️ *Deadline Approaching*

REMINDER: A request deadline is approaching:

🔢 *Number:* {{request_number}}
📋 *Title:* {{request_title}}
📅 *Due Date:* {{due_date}}
⏰ *Time Remaining:* {{time_remaining}}

Please take action to avoid delays.

🔗 Take Action: {{request_url}}`,

      overdue: `🚨 *URGENT: Request Overdue*

A request is now overdue and requires immediate attention:

🔢 *Number:* {{request_number}}
📋 *Title:* {{request_title}}
📅 *Was Due:* {{due_date}}
⏰ *Overdue by:* {{overdue_duration}}

IMMEDIATE ACTION REQUIRED

🔗 Take Action Now: {{request_url}}`,

      comment_added: `💬 *New Comment Added*

A new comment has been added to your request:

🔢 *Number:* {{request_number}}
📋 *Title:* {{request_title}}
👤 *Comment by:* {{commenter_name}}

Check the system to view the full comment and respond if needed.

🔗 View Comment: {{request_url}}`,

      system_announcement: `📢 *System Announcement*

{{announcement_title}}

{{announcement_message}}

This message was sent to all {{system_name}} users.

🔗 More Info: {{announcement_url}}`
    };
  }

  /**
   * Send message with interactive buttons (WhatsApp Business API feature)
   */
  async sendInteractiveMessage(phoneNumber, message, buttons) {
    try {
      if (!this.isConfigured) {
        return { success: false, error: 'WhatsApp not configured' };
      }

      const payload = {
        messaging_product: 'whatsapp',
        to: phoneNumber,
        type: 'interactive',
        interactive: {
          type: 'button',
          body: {
            text: message
          },
          action: {
            buttons: buttons.map((button, index) => ({
              type: 'reply',
              reply: {
                id: button.id || `btn_${index}`,
                title: button.title.substring(0, 20) // WhatsApp button title limit
              }
            }))
          }
        }
      };

      const response = await axios.post(
        `${this.config.apiUrl}/messages`,
        payload,
        {
          headers: {
            'Authorization': `Bearer ${this.config.token}`,
            'Content-Type': 'application/json'
          },
          timeout: 10000
        }
      );

      return {
        success: true,
        messageId: response.data.messages[0].id,
        recipient: phoneNumber
      };

    } catch (error) {
      logger.error(`WhatsApp interactive message failed:`, error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Send template message (for pre-approved templates)
   */
  async sendTemplateMessage(phoneNumber, templateName, templateData = {}) {
    try {
      if (!this.isConfigured) {
        return { success: false, error: 'WhatsApp not configured' };
      }

      const payload = {
        messaging_product: 'whatsapp',
        to: phoneNumber,
        type: 'template',
        template: {
          name: templateName,
          language: {
            code: 'en' // or your preferred language
          },
          components: []
        }
      };

      // Add template parameters if provided
      if (templateData.body && Array.isArray(templateData.body)) {
        payload.template.components.push({
          type: 'body',
          parameters: templateData.body.map(param => ({
            type: 'text',
            text: param
          }))
        });
      }

      const response = await axios.post(
        `${this.config.apiUrl}/messages`,
        payload,
        {
          headers: {
            'Authorization': `Bearer ${this.config.token}`,
            'Content-Type': 'application/json'
          },
          timeout: 10000
        }
      );

      return {
        success: true,
        messageId: response.data.messages[0].id,
        recipient: phoneNumber
      };

    } catch (error) {
      logger.error(`WhatsApp template message failed:`, error);
      return { success: false, error: error.message };
    }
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
   * Validate WhatsApp configuration
   */
  validateConfiguration() {
    const required = ['apiUrl', 'token'];
    const missing = required.filter(key => !this.config[key]);
    
    if (missing.length > 0) {
      logger.error(`WhatsApp configuration missing: ${missing.join(', ')}`);
      return { 
        success: false, 
        error: `Missing configuration: ${missing.join(', ')}` 
      };
    }
    
    logger.info('WhatsApp configuration validated successfully');
    return { success: true };
  }

  /**
   * Get WhatsApp delivery statistics
   */
  async getDeliveryStats() {
    try {
      if (!this.isConfigured) {
        return { success: false, error: 'WhatsApp not configured' };
      }

      // This would query WhatsApp Business API for analytics
      // For now, return mock stats
      return {
        success: true,
        sent: 0,
        delivered: 0,
        read: 0,
        failed: 0
      };
    } catch (error) {
      logger.error('Failed to get WhatsApp delivery stats:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Handle incoming WhatsApp webhooks
   */
  async handleWebhook(webhookData) {
    try {
      if (webhookData.object !== 'whatsapp_business_account') {
        return { success: false, error: 'Invalid webhook object' };
      }

      for (const entry of webhookData.entry) {
        for (const change of entry.changes) {
          if (change.field === 'messages') {
            await this.processIncomingMessage(change.value);
          } else if (change.field === 'message_deliveries') {
            await this.processDeliveryStatus(change.value);
          }
        }
      }

      return { success: true };
    } catch (error) {
      logger.error('WhatsApp webhook processing failed:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Process incoming WhatsApp messages
   */
  async processIncomingMessage(messageData) {
    try {
      if (!messageData.messages) return;

      for (const message of messageData.messages) {
        const from = message.from;
        const messageType = message.type;
        let messageText = '';

        switch (messageType) {
          case 'text':
            messageText = message.text.body;
            break;
          case 'button':
            messageText = message.button.text;
            break;
          case 'interactive':
            messageText = message.interactive.button_reply?.title || 
                         message.interactive.list_reply?.title || '';
            break;
        }

        logger.info(`WhatsApp message received from ${from}: ${messageText}`);

        // Process auto-responses or commands here
        await this.processAutoResponse(from, messageText, message);
      }
    } catch (error) {
      logger.error('Failed to process incoming WhatsApp message:', error);
    }
  }

  /**
   * Process delivery status updates
   */
  async processDeliveryStatus(statusData) {
    try {
      for (const status of statusData.statuses || []) {
        const messageId = status.id;
        const statusType = status.status; // sent, delivered, read, failed
        
        logger.info(`WhatsApp message ${messageId} status: ${statusType}`);
        
        // Update notification delivery status in database
        // This would be implemented based on your notification tracking needs
      }
    } catch (error) {
      logger.error('Failed to process WhatsApp delivery status:', error);
    }
  }

  /**
   * Process auto-responses to incoming messages
   */
  async processAutoResponse(phoneNumber, messageText, originalMessage) {
    try {
      const lowerText = messageText.toLowerCase().trim();
      
      // Auto-responses for common keywords
      if (['help', 'support', 'assistance'].includes(lowerText)) {
        const helpMessage = `🤖 *AfriAccess Help*

I'm here to help! Here are some things you can do:

• Type *STATUS* to check your request status
• Type *HELP* to see this message again
• For technical support, contact: ${process.env.SUPPORT_EMAIL || 'support@africell.sl'}

_This is an automated response_`;

        await this.sendMessage(phoneNumber, helpMessage);
      } else if (['status', 'my requests', 'requests'].includes(lowerText)) {
        const statusMessage = `📋 *Request Status*

To check your request status, please visit:
${process.env.FRONTEND_URL || 'https://afriaccess.africell.sl'}

Or contact your supervisor for assistance.

_This is an automated response_`;

        await this.sendMessage(phoneNumber, statusMessage);
      } else if (['stop', 'unsubscribe', 'opt out'].includes(lowerText)) {
        const stopMessage = `🛑 *Unsubscribe Request*

To unsubscribe from WhatsApp notifications, please contact your system administrator or update your notification preferences in the AfriAccess system.

Note: You may still receive critical notifications for active requests.

_This is an automated response_`;

        await this.sendMessage(phoneNumber, stopMessage);
      }
    } catch (error) {
      logger.error('Failed to process WhatsApp auto-response:', error);
    }
  }

  /**
   * Format phone number for WhatsApp
   */
  formatPhoneNumber(phoneNumber) {
    return cleanPhoneNumber(phoneNumber);
  }

  /**
   * Check if phone number is valid for WhatsApp
   */
  isValidPhoneNumber(phoneNumber) {
    const cleaned = cleanPhoneNumber(phoneNumber);
    // WhatsApp requires country code + number
    return /^232\d{8}$/.test(cleaned);
  }
}

module.exports = new WhatsAppService();
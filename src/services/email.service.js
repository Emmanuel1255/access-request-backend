// src/services/email.service.js (Enhanced for Sprint 4 Week 1)
const nodemailer = require('nodemailer');
const logger = require('../utils/logger');

class EmailService {
  constructor() {
    this.transporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      port: parseInt(process.env.EMAIL_PORT) || 587,
      secure: process.env.EMAIL_SECURE === 'true',
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASSWORD,
      },
      tls: {
        rejectUnauthorized: false,
      },
    });
  }

  /**
   * Send OTP email (existing method)
   */
  async sendOTP(email, otp, type = 'login') {
    try {
      const subject = `Your AfriAccess OTP Code - ${type.toUpperCase()}`;
      const html = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #2c5aa0;">AfriAccess Request Approval System</h2>
          <p>Your ${type} verification code is:</p>
          <div style="background-color: #f8f9fa; padding: 20px; text-align: center; margin: 20px 0;">
            <h1 style="color: #2c5aa0; font-size: 32px; margin: 0;">${otp}</h1>
          </div>
          <p>This code will expire in 5 minutes.</p>
          <p style="color: #666;">If you didn't request this code, please contact support.</p>
        </div>
      `;

      const result = await this.transporter.sendMail({
        from: process.env.EMAIL_FROM || 'noreply@africell.sl',
        to: email,
        subject,
        html,
      });

      logger.info(`OTP email sent to ${email}`);
      return { success: true, messageId: result.messageId };
    } catch (error) {
      logger.error('Failed to send OTP email:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Send notification email (new method for unified notifications)
   */
  async sendNotificationEmail(email, subject, htmlBody, textBody = null, notification = null) {
    try {
      const mailOptions = {
        from: process.env.EMAIL_FROM || 'AfriAccess System <noreply@africell.sl>',
        to: email,
        subject: subject,
        html: htmlBody
      };

      // Add plain text version if provided
      if (textBody) {
        mailOptions.text = textBody;
      }

      // Add notification metadata to headers
      if (notification) {
        mailOptions.headers = {
          'X-Notification-ID': notification.id,
          'X-Notification-Type': notification.type,
          'X-Priority': this.mapPriorityToHeader(notification.priority)
        };
      }

      const result = await this.transporter.sendMail(mailOptions);

      logger.info(`Notification email sent to ${email}: ${subject}`);
      return { 
        success: true, 
        messageId: result.messageId,
        recipient: email 
      };

    } catch (error) {
      logger.error(`Failed to send notification email to ${email}:`, error);
      return { 
        success: false, 
        error: error.message,
        recipient: email 
      };
    }
  }

  /**
   * Send request-related email notifications
   */
  async sendRequestNotification(type, userEmail, requestData, templateVariables = {}) {
    try {
      const templates = this.getRequestEmailTemplates();
      const template = templates[type];
      
      if (!template) {
        throw new Error(`Email template not found for type: ${type}`);
      }

      const variables = {
        ...templateVariables,
        user_name: requestData.requesterName || 'User',
        request_number: requestData.requestNumber,
        request_title: requestData.title,
        request_url: `${process.env.FRONTEND_URL}/requests/${requestData.id}`,
        system_name: 'AfriAccess Request Approval System',
        support_email: process.env.SUPPORT_EMAIL || 'support@africell.sl'
      };

      const subject = this.replaceVariables(template.subject, variables);
      const htmlBody = this.replaceVariables(template.html, variables);
      const textBody = this.replaceVariables(template.text, variables);

      return await this.sendNotificationEmail(userEmail, subject, htmlBody, textBody);

    } catch (error) {
      logger.error(`Failed to send ${type} email to ${userEmail}:`, error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Send bulk notifications
   */
  async sendBulkNotifications(notifications) {
    const results = [];
    const batchSize = 10; // Send in batches to avoid overwhelming the email server

    for (let i = 0; i < notifications.length; i += batchSize) {
      const batch = notifications.slice(i, i + batchSize);
      
      const batchPromises = batch.map(async (notification) => {
        try {
          const result = await this.sendNotificationEmail(
            notification.email,
            notification.subject,
            notification.htmlBody,
            notification.textBody,
            notification.notificationData
          );
          
          return {
            email: notification.email,
            ...result
          };
        } catch (error) {
          return {
            email: notification.email,
            success: false,
            error: error.message
          };
        }
      });

      const batchResults = await Promise.allSettled(batchPromises);
      results.push(...batchResults.map(result => 
        result.status === 'fulfilled' ? result.value : result.reason
      ));

      // Small delay between batches
      if (i + batchSize < notifications.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    const successful = results.filter(r => r.success).length;
    const failed = results.length - successful;

    logger.info(`Bulk email sending completed: ${successful} successful, ${failed} failed`);

    return {
      success: failed === 0,
      total: results.length,
      successful,
      failed,
      results
    };
  }

  /**
   * Get predefined email templates for requests
   */
  getRequestEmailTemplates() {
    return {
      request_submitted: {
        subject: 'Request Submitted: {{request_number}}',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background-color: #2c5aa0; color: white; padding: 20px; text-align: center;">
              <h1 style="margin: 0;">{{system_name}}</h1>
            </div>
            <div style="padding: 30px; background-color: #f8f9fa;">
              <h2 style="color: #2c5aa0;">Request Submitted Successfully</h2>
              <p>Dear {{user_name}},</p>
              <p>Your request has been submitted and is now under review.</p>
              
              <div style="background-color: white; padding: 20px; border-radius: 5px; margin: 20px 0;">
                <strong>Request Details:</strong><br>
                <strong>Number:</strong> {{request_number}}<br>
                <strong>Title:</strong> {{request_title}}<br>
                <strong>Status:</strong> Pending Approval
              </div>
              
              <p>You will be notified once your request has been reviewed.</p>
              
              <div style="text-align: center; margin: 30px 0;">
                <a href="{{request_url}}" style="background-color: #2c5aa0; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px;">View Request</a>
              </div>
            </div>
            <div style="text-align: center; padding: 20px; color: #666; font-size: 12px;">
              <p>This is an automated message from {{system_name}}.</p>
              <p>If you need assistance, contact us at {{support_email}}</p>
            </div>
          </div>
        `,
        text: `
Request Submitted Successfully

Dear {{user_name}},

Your request has been submitted and is now under review.

Request Details:
- Number: {{request_number}}
- Title: {{request_title}}
- Status: Pending Approval

You will be notified once your request has been reviewed.

View your request: {{request_url}}

This is an automated message from {{system_name}}.
If you need assistance, contact us at {{support_email}}
        `
      },

      approval_required: {
        subject: 'Approval Required: {{request_number}}',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background-color: #ffc107; color: #212529; padding: 20px; text-align: center;">
              <h1 style="margin: 0;">{{system_name}}</h1>
            </div>
            <div style="padding: 30px; background-color: #f8f9fa;">
              <h2 style="color: #ffc107;">⏰ Approval Required</h2>
              <p>Dear {{user_name}},</p>
              <p>A request requires your approval.</p>
              
              <div style="background-color: white; padding: 20px; border-radius: 5px; margin: 20px 0;">
                <strong>Request Details:</strong><br>
                <strong>Number:</strong> {{request_number}}<br>
                <strong>Title:</strong> {{request_title}}<br>
                <strong>Requester:</strong> {{requester_name}}<br>
                <strong>Priority:</strong> {{priority}}
              </div>
              
              <p>Please review and take action on this request at your earliest convenience.</p>
              
              <div style="text-align: center; margin: 30px 0;">
                <a href="{{request_url}}" style="background-color: #ffc107; color: #212529; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold;">Review Request</a>
              </div>
            </div>
            <div style="text-align: center; padding: 20px; color: #666; font-size: 12px;">
              <p>This is an automated message from {{system_name}}.</p>
              <p>If you need assistance, contact us at {{support_email}}</p>
            </div>
          </div>
        `,
        text: `
Approval Required

Dear {{user_name}},

A request requires your approval.

Request Details:
- Number: {{request_number}}
- Title: {{request_title}}
- Requester: {{requester_name}}
- Priority: {{priority}}

Please review and take action on this request at your earliest convenience.

Review request: {{request_url}}

This is an automated message from {{system_name}}.
If you need assistance, contact us at {{support_email}}
        `
      },

      request_approved: {
        subject: 'Request Approved: {{request_number}}',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background-color: #28a745; color: white; padding: 20px; text-align: center;">
              <h1 style="margin: 0;">{{system_name}}</h1>
            </div>
            <div style="padding: 30px; background-color: #f8f9fa;">
              <h2 style="color: #28a745;">✅ Request Approved</h2>
              <p>Dear {{user_name}},</p>
              <p>Great news! Your request has been approved.</p>
              
              <div style="background-color: white; padding: 20px; border-radius: 5px; margin: 20px 0;">
                <strong>Request Details:</strong><br>
                <strong>Number:</strong> {{request_number}}<br>
                <strong>Title:</strong> {{request_title}}<br>
                <strong>Status:</strong> Approved<br>
                <strong>Approved By:</strong> {{approver_name}}<br>
                <strong>Approval Date:</strong> {{approval_date}}
              </div>
              
              <p>{{approval_comments}}</p>
              
              <div style="text-align: center; margin: 30px 0;">
                <a href="{{request_url}}" style="background-color: #28a745; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px;">View Request</a>
              </div>
            </div>
            <div style="text-align: center; padding: 20px; color: #666; font-size: 12px;">
              <p>This is an automated message from {{system_name}}.</p>
              <p>If you need assistance, contact us at {{support_email}}</p>
            </div>
          </div>
        `,
        text: `
Request Approved

Dear {{user_name}},

Great news! Your request has been approved.

Request Details:
- Number: {{request_number}}
- Title: {{request_title}}
- Status: Approved
- Approved By: {{approver_name}}
- Approval Date: {{approval_date}}

{{approval_comments}}

View your request: {{request_url}}

This is an automated message from {{system_name}}.
If you need assistance, contact us at {{support_email}}
        `
      },

      request_rejected: {
        subject: 'Request Rejected: {{request_number}}',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background-color: #dc3545; color: white; padding: 20px; text-align: center;">
              <h1 style="margin: 0;">{{system_name}}</h1>
            </div>
            <div style="padding: 30px; background-color: #f8f9fa;">
              <h2 style="color: #dc3545;">❌ Request Rejected</h2>
              <p>Dear {{user_name}},</p>
              <p>We regret to inform you that your request has been rejected.</p>
              
              <div style="background-color: white; padding: 20px; border-radius: 5px; margin: 20px 0;">
                <strong>Request Details:</strong><br>
                <strong>Number:</strong> {{request_number}}<br>
                <strong>Title:</strong> {{request_title}}<br>
                <strong>Status:</strong> Rejected<br>
                <strong>Reviewed By:</strong> {{approver_name}}<br>
                <strong>Rejection Date:</strong> {{rejection_date}}
              </div>
              
              <div style="background-color: #fff3cd; border-left: 4px solid #ffc107; padding: 15px; margin: 20px 0;">
                <strong>Reason for Rejection:</strong><br>
                {{rejection_comments}}
              </div>
              
              <p>If you have questions about this decision or would like to submit a revised request, please contact your supervisor or the approval team.</p>
              
              <div style="text-align: center; margin: 30px 0;">
                <a href="{{request_url}}" style="background-color: #dc3545; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px;">View Request</a>
              </div>
            </div>
            <div style="text-align: center; padding: 20px; color: #666; font-size: 12px;">
              <p>This is an automated message from {{system_name}}.</p>
              <p>If you need assistance, contact us at {{support_email}}</p>
            </div>
          </div>
        `,
        text: `
Request Rejected

Dear {{user_name}},

We regret to inform you that your request has been rejected.

Request Details:
- Number: {{request_number}}
- Title: {{request_title}}
- Status: Rejected
- Reviewed By: {{approver_name}}
- Rejection Date: {{rejection_date}}

Reason for Rejection:
{{rejection_comments}}

If you have questions about this decision or would like to submit a revised request, please contact your supervisor or the approval team.

View your request: {{request_url}}

This is an automated message from {{system_name}}.
If you need assistance, contact us at {{support_email}}
        `
      },

      deadline_approaching: {
        subject: 'Reminder: Request Deadline Approaching - {{request_number}}',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background-color: #fd7e14; color: white; padding: 20px; text-align: center;">
              <h1 style="margin: 0;">{{system_name}}</h1>
            </div>
            <div style="padding: 30px; background-color: #f8f9fa;">
              <h2 style="color: #fd7e14;">⚠️ Deadline Approaching</h2>
              <p>Dear {{user_name}},</p>
              <p>This is a reminder that a request deadline is approaching.</p>
              
              <div style="background-color: white; padding: 20px; border-radius: 5px; margin: 20px 0;">
                <strong>Request Details:</strong><br>
                <strong>Number:</strong> {{request_number}}<br>
                <strong>Title:</strong> {{request_title}}<br>
                <strong>Due Date:</strong> {{due_date}}<br>
                <strong>Time Remaining:</strong> {{time_remaining}}
              </div>
              
              <p>Please take action on this request to avoid delays.</p>
              
              <div style="text-align: center; margin: 30px 0;">
                <a href="{{request_url}}" style="background-color: #fd7e14; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px;">Take Action</a>
              </div>
            </div>
            <div style="text-align: center; padding: 20px; color: #666; font-size: 12px;">
              <p>This is an automated message from {{system_name}}.</p>
              <p>If you need assistance, contact us at {{support_email}}</p>
            </div>
          </div>
        `,
        text: `
Deadline Approaching

Dear {{user_name}},

This is a reminder that a request deadline is approaching.

Request Details:
- Number: {{request_number}}
- Title: {{request_title}}
- Due Date: {{due_date}}
- Time Remaining: {{time_remaining}}

Please take action on this request to avoid delays.

Take action: {{request_url}}

This is an automated message from {{system_name}}.
If you need assistance, contact us at {{support_email}}
        `
      }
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
   * Map notification priority to email header priority
   */
  mapPriorityToHeader(priority) {
    const mapping = {
      'low': '5',
      'normal': '3',
      'high': '2',
      'urgent': '1',
      'critical': '1'
    };
    return mapping[priority] || '3';
  }

  /**
   * Validate email configuration
   */
  async validateConfiguration() {
    try {
      await this.transporter.verify();
      logger.info('Email configuration validated successfully');
      return { success: true };
    } catch (error) {
      logger.error('Email configuration validation failed:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get email delivery statistics
   */
  async getDeliveryStats() {
    // This would typically be implemented with a proper email tracking service
    // For now, return mock stats
    return {
      sent: 0,
      delivered: 0,
      bounced: 0,
      opened: 0,
      clicked: 0
    };
  }
}

module.exports = new EmailService();
// src/seeders/notifications.seeder.js
const { NotificationTemplate, Notification, InAppNotification, User } = require('../models');
const logger = require('../utils/logger');

class NotificationSeeder {
  async createNotificationTemplates() {
    const templates = [
      {
        key: 'request_submitted',
        name: 'Request Submitted',
        description: 'Notification sent when a user submits a request',
        type: 'request_submitted',
        category: 'workflow',
        priority: 'normal',
        channels: JSON.stringify(['email', 'sms', 'whatsapp', 'in_app']),
        isActive: true,
        
        // Email content
        emailSubject: 'Request Submitted: {{request_number}}',
        emailBody: `
          <h2>Request Submitted Successfully</h2>
          <p>Dear {{user_name}},</p>
          <p>Your request has been submitted and is now under review.</p>
          <div style="background:#f5f5f5; padding:15px; margin:20px 0;">
            <strong>Request Details:</strong><br>
            Number: {{request_number}}<br>
            Title: {{request_title}}<br>
            Status: Pending Approval
          </div>
          <p>You will be notified once your request has been reviewed.</p>
          <p><a href="{{request_url}}">View Request</a></p>
        `,
        emailBodyText: 'Your request {{request_number}} has been submitted for approval. View: {{request_url}}',
        
        // SMS content
        smsBody: 'AfriAccess: Your request {{request_number}} has been submitted for approval.',
        
        // WhatsApp content
        whatsappBody: '📝 Your request {{request_number}} - {{request_title}} has been submitted successfully and is under review.',
        
        // In-app content
        inAppTitle: 'Request Submitted',
        inAppMessage: 'Your request {{request_number}} has been submitted for approval.',
        inAppIcon: 'check-circle',
        inAppColor: 'green',
        inAppActionText: 'View Request',
        inAppActionUrl: '/requests/{{request_id}}',
        
        variables: JSON.stringify([
          { name: 'user_name', type: 'string', required: true },
          { name: 'request_number', type: 'string', required: true },
          { name: 'request_title', type: 'string', required: true },
          { name: 'request_id', type: 'number', required: true },
          { name: 'request_url', type: 'string', required: true }
        ])
      },

      {
        key: 'approval_required',
        name: 'Approval Required',
        description: 'Notification sent to approvers when action is required',
        type: 'approval_required',
        category: 'workflow',
        priority: 'high',
        channels: JSON.stringify(['email', 'sms', 'whatsapp', 'in_app']),
        isActive: true,
        
        emailSubject: 'Approval Required: {{request_number}}',
        emailBody: `
          <h2 style="color: #ffc107;">⏰ Approval Required</h2>
          <p>Dear {{user_name}},</p>
          <p>A request requires your approval.</p>
          <div style="background:#fff3cd; padding:15px; margin:20px 0;">
            <strong>Request Details:</strong><br>
            Number: {{request_number}}<br>
            Title: {{request_title}}<br>
            Requester: {{requester_name}}<br>
            Priority: {{priority}}
          </div>
          <p><a href="{{request_url}}" style="background:#ffc107; color:#000; padding:10px 20px; text-decoration:none;">Review Request</a></p>
        `,
        
        smsBody: 'AfriAccess: Request {{request_number}} requires your approval. Priority: {{priority}}',
        
        whatsappBody: '⏰ APPROVAL REQUIRED: Request {{request_number}} - {{request_title}} needs your review. Priority: {{priority}}',
        
        inAppTitle: 'Approval Required',
        inAppMessage: 'Request {{request_number}} requires your approval',
        inAppIcon: 'clock',
        inAppColor: 'yellow',
        inAppActionText: 'Review Now',
        inAppActionUrl: '/requests/{{request_id}}/approve',
        
        variables: JSON.stringify([
          { name: 'user_name', type: 'string', required: true },
          { name: 'request_number', type: 'string', required: true },
          { name: 'request_title', type: 'string', required: true },
          { name: 'request_id', type: 'number', required: true },
          { name: 'requester_name', type: 'string', required: true },
          { name: 'priority', type: 'string', required: true },
          { name: 'request_url', type: 'string', required: true }
        ])
      },

      {
        key: 'request_approved',
        name: 'Request Approved',
        description: 'Notification sent when a request is approved',
        type: 'request_approved',
        category: 'workflow',
        priority: 'normal',
        channels: JSON.stringify(['email', 'sms', 'whatsapp', 'in_app']),
        isActive: true,
        
        emailSubject: 'Request Approved: {{request_number}}',
        emailBody: `
          <h2 style="color: #28a745;">✅ Request Approved</h2>
          <p>Dear {{user_name}},</p>
          <p>Great news! Your request has been approved.</p>
          <div style="background:#d4edda; padding:15px; margin:20px 0;">
            <strong>Request Details:</strong><br>
            Number: {{request_number}}<br>
            Title: {{request_title}}<br>
            Approved by: {{approver_name}}<br>
            Date: {{approval_date}}
          </div>
          {{#if approval_comments}}<p><strong>Comments:</strong> {{approval_comments}}</p>{{/if}}
          <p><a href="{{request_url}}">View Request</a></p>
        `,
        
        smsBody: 'AfriAccess: Good news! Your request {{request_number}} has been approved.',
        
        whatsappBody: '✅ APPROVED: Your request {{request_number}} - {{request_title}} has been approved by {{approver_name}}!',
        
        inAppTitle: 'Request Approved',
        inAppMessage: 'Your request {{request_number}} has been approved',
        inAppIcon: 'check-circle',
        inAppColor: 'green',
        inAppActionText: 'View Details',
        inAppActionUrl: '/requests/{{request_id}}',
        
        variables: JSON.stringify([
          { name: 'user_name', type: 'string', required: true },
          { name: 'request_number', type: 'string', required: true },
          { name: 'request_title', type: 'string', required: true },
          { name: 'request_id', type: 'number', required: true },
          { name: 'approver_name', type: 'string', required: true },
          { name: 'approval_date', type: 'string', required: true },
          { name: 'approval_comments', type: 'string', required: false },
          { name: 'request_url', type: 'string', required: true }
        ])
      },

      {
        key: 'request_rejected',
        name: 'Request Rejected',
        description: 'Notification sent when a request is rejected',
        type: 'request_rejected',
        category: 'workflow',
        priority: 'high',
        channels: JSON.stringify(['email', 'sms', 'whatsapp', 'in_app']),
        isActive: true,
        
        emailSubject: 'Request Rejected: {{request_number}}',
        emailBody: `
          <h2 style="color: #dc3545;">❌ Request Rejected</h2>
          <p>Dear {{user_name}},</p>
          <p>We regret to inform you that your request has been rejected.</p>
          <div style="background:#f8d7da; padding:15px; margin:20px 0;">
            <strong>Request Details:</strong><br>
            Number: {{request_number}}<br>
            Title: {{request_title}}<br>
            Reviewed by: {{approver_name}}<br>
            Date: {{rejection_date}}
          </div>
          {{#if rejection_comments}}
          <div style="background:#fff3cd; padding:15px; margin:20px 0;">
            <strong>Reason:</strong> {{rejection_comments}}
          </div>
          {{/if}}
          <p><a href="{{request_url}}">View Request</a></p>
        `,
        
        smsBody: 'AfriAccess: Your request {{request_number}} has been rejected. Please check the system for details.',
        
        whatsappBody: '❌ REJECTED: Your request {{request_number}} - {{request_title}} has been rejected. Reason: {{rejection_comments}}',
        
        inAppTitle: 'Request Rejected',
        inAppMessage: 'Your request {{request_number}} has been rejected',
        inAppIcon: 'x-circle',
        inAppColor: 'red',
        inAppActionText: 'View Details',
        inAppActionUrl: '/requests/{{request_id}}',
        
        variables: JSON.stringify([
          { name: 'user_name', type: 'string', required: true },
          { name: 'request_number', type: 'string', required: true },
          { name: 'request_title', type: 'string', required: true },
          { name: 'request_id', type: 'number', required: true },
          { name: 'approver_name', type: 'string', required: true },
          { name: 'rejection_date', type: 'string', required: true },
          { name: 'rejection_comments', type: 'string', required: false },
          { name: 'request_url', type: 'string', required: true }
        ])
      },

      {
        key: 'deadline_approaching',
        name: 'Deadline Approaching',
        description: 'Notification sent when request deadline is approaching',
        type: 'deadline_approaching',
        category: 'reminder',
        priority: 'urgent',
        channels: JSON.stringify(['email', 'sms', 'whatsapp', 'in_app']),
        isActive: true,
        
        emailSubject: 'REMINDER: Deadline Approaching - {{request_number}}',
        emailBody: `
          <h2 style="color: #fd7e14;">⚠️ Deadline Approaching</h2>
          <p>Dear {{user_name}},</p>
          <p>This is a reminder that a request deadline is approaching.</p>
          <div style="background:#ffeaa7; padding:15px; margin:20px 0;">
            <strong>Request Details:</strong><br>
            Number: {{request_number}}<br>
            Title: {{request_title}}<br>
            Due Date: {{due_date}}<br>
            Time Remaining: {{time_remaining}}
          </div>
          <p><a href="{{request_url}}" style="background:#fd7e14; color:#fff; padding:10px 20px; text-decoration:none;">Take Action</a></p>
        `,
        
        smsBody: 'AfriAccess: REMINDER - Request {{request_number}} deadline approaching. Due: {{due_date}}',
        
        whatsappBody: '⚠️ DEADLINE APPROACHING: Request {{request_number}} is due {{due_date}}. Time remaining: {{time_remaining}}',
        
        inAppTitle: 'Deadline Approaching',
        inAppMessage: 'Request {{request_number}} deadline is approaching',
        inAppIcon: 'alert-triangle',
        inAppColor: 'yellow',
        inAppActionText: 'Take Action',
        inAppActionUrl: '/requests/{{request_id}}',
        
        variables: JSON.stringify([
          { name: 'user_name', type: 'string', required: true },
          { name: 'request_number', type: 'string', required: true },
          { name: 'request_title', type: 'string', required: true },
          { name: 'request_id', type: 'number', required: true },
          { name: 'due_date', type: 'string', required: true },
          { name: 'time_remaining', type: 'string', required: true },
          { name: 'request_url', type: 'string', required: true }
        ])
      },

      {
        key: 'request_overdue',
        name: 'Request Overdue',
        description: 'Notification sent when a request becomes overdue',
        type: 'overdue',
        category: 'alert',
        priority: 'critical',
        channels: JSON.stringify(['email', 'sms', 'whatsapp', 'in_app']),
        isActive: true,
        
        emailSubject: 'URGENT: Request Overdue - {{request_number}}',
        emailBody: `
          <h2 style="color: #dc3545;">🚨 URGENT: Request Overdue</h2>
          <p>Dear {{user_name}},</p>
          <p>A request is now overdue and requires immediate attention.</p>
          <div style="background:#f8d7da; padding:15px; margin:20px 0; border-left: 4px solid #dc3545;">
            <strong>Request Details:</strong><br>
            Number: {{request_number}}<br>
            Title: {{request_title}}<br>
            Was Due: {{due_date}}<br>
            Overdue by: {{overdue_duration}}
          </div>
          <p><strong>IMMEDIATE ACTION REQUIRED</strong></p>
          <p><a href="{{request_url}}" style="background:#dc3545; color:#fff; padding:10px 20px; text-decoration:none;">Take Action Now</a></p>
        `,
        
        smsBody: 'AfriAccess: URGENT - Request {{request_number}} is overdue. Immediate action required.',
        
        whatsappBody: '🚨 OVERDUE: Request {{request_number}} - {{request_title}} is overdue by {{overdue_duration}}. IMMEDIATE ACTION REQUIRED!',
        
        inAppTitle: 'Request Overdue',
        inAppMessage: 'Request {{request_number}} is overdue - immediate action required',
        inAppIcon: 'alert-circle',
        inAppColor: 'red',
        inAppActionText: 'Take Action Now',
        inAppActionUrl: '/requests/{{request_id}}',
        
        variables: JSON.stringify([
          { name: 'user_name', type: 'string', required: true },
          { name: 'request_number', type: 'string', required: true },
          { name: 'request_title', type: 'string', required: true },
          { name: 'request_id', type: 'number', required: true },
          { name: 'due_date', type: 'string', required: true },
          { name: 'overdue_duration', type: 'string', required: true },
          { name: 'request_url', type: 'string', required: true }
        ])
      },

      {
        key: 'comment_added',
        name: 'Comment Added',
        description: 'Notification sent when a comment is added to a request',
        type: 'comment_added',
        category: 'communication',
        priority: 'normal',
        channels: JSON.stringify(['email', 'whatsapp', 'in_app']),
        isActive: true,
        
        emailSubject: 'New Comment: {{request_number}}',
        emailBody: `
          <h2>💬 New Comment Added</h2>
          <p>Dear {{user_name}},</p>
          <p>A new comment has been added to your request.</p>
          <div style="background:#e7f3ff; padding:15px; margin:20px 0;">
            <strong>Request:</strong> {{request_number}} - {{request_title}}<br>
            <strong>Comment by:</strong> {{commenter_name}}<br>
            <strong>Date:</strong> {{comment_date}}
          </div>
          <div style="background:#f8f9fa; padding:15px; margin:20px 0; border-left: 4px solid #007bff;">
            {{comment_text}}
          </div>
          <p><a href="{{request_url}}">View Request</a></p>
        `,
        
        whatsappBody: '💬 New comment on request {{request_number}} by {{commenter_name}}: {{comment_preview}}',
        
        inAppTitle: 'New Comment',
        inAppMessage: '{{commenter_name}} added a comment to request {{request_number}}',
        inAppIcon: 'message-square',
        inAppColor: 'blue',
        inAppActionText: 'View Comment',
        inAppActionUrl: '/requests/{{request_id}}#comments',
        
        variables: JSON.stringify([
          { name: 'user_name', type: 'string', required: true },
          { name: 'request_number', type: 'string', required: true },
          { name: 'request_title', type: 'string', required: true },
          { name: 'request_id', type: 'number', required: true },
          { name: 'commenter_name', type: 'string', required: true },
          { name: 'comment_date', type: 'string', required: true },
          { name: 'comment_text', type: 'string', required: true },
          { name: 'comment_preview', type: 'string', required: true },
          { name: 'request_url', type: 'string', required: true }
        ])
      }
    ];

    for (const template of templates) {
      try {
        const [created, wasCreated] = await NotificationTemplate.findOrCreate({
          where: { key: template.key },
          defaults: template
        });

        if (wasCreated) {
          logger.info(`Created notification template: ${template.key}`);
        } else {
          // Update existing template
          await created.update(template);
          logger.info(`Updated notification template: ${template.key}`);
        }
      } catch (error) {
        logger.error(`Failed to create template ${template.key}:`, error);
      }
    }
  }

  async createSampleNotifications() {
    try {
      // Get some users for sample notifications
      const users = await User.findAll({ limit: 3 });
      if (users.length === 0) {
        logger.warn('No users found for sample notifications');
        return;
      }

      const sampleNotifications = [
        {
          userId: users[0].id,
          type: 'request_submitted',
          category: 'workflow',
          priority: 'normal',
          title: 'Request Submitted Successfully',
          message: 'Your access request REQ-2025-001 has been submitted for approval.',
          templateId: 'request_submitted',
          channels: JSON.stringify(['email', 'in_app']),
          recipients: JSON.stringify({
            email: { email: users[0].email, name: users[0].username },
            in_app: { userId: users[0].id, username: users[0].username }
          }),
          relatedEntityType: 'request',
          relatedEntityId: 1,
          sentAt: new Date(),
          deliveryStatus: JSON.stringify({
            email: { status: 'sent', timestamp: new Date().toISOString() },
            in_app: { status: 'sent', timestamp: new Date().toISOString() }
          })
        },
        {
          userId: users[1].id,
          type: 'approval_required',
          category: 'workflow',
          priority: 'high',
          title: 'Approval Required',
          message: 'Request REQ-2025-002 requires your approval.',
          templateId: 'approval_required',
          channels: JSON.stringify(['email', 'sms', 'in_app']),
          recipients: JSON.stringify({
            email: { email: users[1].email, name: users[1].username },
            sms: { phoneNumber: users[1].phoneNumber, name: users[1].username },
            in_app: { userId: users[1].id, username: users[1].username }
          }),
          relatedEntityType: 'request',
          relatedEntityId: 2,
          sentAt: new Date(),
          deliveryStatus: JSON.stringify({
            email: { status: 'sent', timestamp: new Date().toISOString() },
            sms: { status: 'sent', timestamp: new Date().toISOString() },
            in_app: { status: 'sent', timestamp: new Date().toISOString() }
          })
        }
      ];

      for (const notificationData of sampleNotifications) {
        const notification = await Notification.create(notificationData);
        
        // Create corresponding in-app notification
        await InAppNotification.create({
          notificationId: notification.id,
          userId: notification.userId,
          title: notification.title,
          message: notification.message,
          type: notification.type === 'approval_required' ? 'approval_required' : 'info',
          icon: notification.type === 'approval_required' ? 'clock' : 'check-circle',
          color: notification.type === 'approval_required' ? 'yellow' : 'green',
          actionUrl: `/requests/${notification.relatedEntityId}`,
          actionText: notification.type === 'approval_required' ? 'Review Now' : 'View Request',
          relatedEntityType: notification.relatedEntityType,
          relatedEntityId: notification.relatedEntityId
        });
      }

      logger.info(`Created ${sampleNotifications.length} sample notifications`);

    } catch (error) {
      logger.error('Failed to create sample notifications:', error);
    }
  }

  async run() {
    try {
      logger.info('Starting notification seeding...');
      
      await this.createNotificationTemplates();
      await this.createSampleNotifications();
      
      logger.info('Notification seeding completed successfully');
    } catch (error) {
      logger.error('Notification seeding failed:', error);
      throw error;
    }
  }
}

module.exports = new NotificationSeeder();  
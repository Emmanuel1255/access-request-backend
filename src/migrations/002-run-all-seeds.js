// Run this with: node src/seeders/run-all-seeds.js

const { User, FormTemplate, ApprovalConfig, Request, NotificationTemplate } = require('../models');
const QRService = require('../services/qr.service');
const logger = require('../utils/logger');
const bcrypt = require('bcryptjs');

async function runAllSeeds() {
  try {
    logger.info('Starting complete database seeding...');
    
    await seedUsers();
    await seedFormTemplates();
    await seedNotificationTemplates();
    await seedSampleRequests();
    await generateSampleQRCodes();
    
    logger.info('All seeding completed successfully');
    process.exit(0);
    
  } catch (error) {
    logger.error('Seeding failed:', error);
    process.exit(1);
  }
}

async function seedUsers() {
  try {
    const hashedPassword = await bcrypt.hash('password123', 12);
    
    const users = [
      {
        username: 'admin',
        email: 'admin@africell.sl',
        passwordHash: hashedPassword,
        role: 'admin',
        authType: 'ad',
        adUsername: 'admin',
        isActive: true,
        phoneNumber: '+23277000001',
        department: 'Administration',
        position: 'System Administrator'
      },
      {
        username: 'manager1',
        email: 'manager1@africell.sl',
        passwordHash: hashedPassword,
        role: 'manager',
        authType: 'ad',
        adUsername: 'manager1',
        isActive: true,
        phoneNumber: '+23277000002',
        department: 'IT',
        position: 'IT Manager'
      },
      {
        username: 'approver1',
        email: 'approver1@africell.sl',
        passwordHash: hashedPassword,
        role: 'approver',
        authType: 'ad',
        adUsername: 'approver1',
        isActive: true,
        phoneNumber: '+23277000003',
        department: 'Security',
        position: 'Security Manager'
      },
      {
        username: 'user1',
        email: 'user1@africell.sl',
        passwordHash: hashedPassword,
        role: 'user',
        authType: 'ad',
        adUsername: 'user1',
        isActive: true,
        phoneNumber: '+23277000004',
        department: 'Operations',
        position: 'Network Engineer'
      },
      {
        username: 'guard1',
        email: 'guard1@africell.sl',
        passwordHash: hashedPassword,
        role: 'approver',
        authType: 'ad',
        adUsername: 'guard1',
        isActive: true,
        phoneNumber: '+23277000005',
        department: 'Security',
        position: 'Security Guard'
      }
    ];

    for (const userData of users) {
      await User.findOrCreate({
        where: { username: userData.username },
        defaults: userData
      });
    }

    logger.info('Users seeded successfully');
  } catch (error) {
    logger.error('User seeding failed:', error);
    throw error;
  }
}

async function seedFormTemplates() {
  try {
    const manager = await User.findOne({ where: { role: 'manager' } });
    const approver = await User.findOne({ where: { role: 'approver' } });

    const template = {
      templateName: 'System Access Request',
      description: 'Request access to company systems and facilities',
      category: 'IT Security',
      isActive: true,
      createdBy: manager.id,
      formSchema: JSON.stringify({
        fields: [
          {
            type: 'text',
            name: 'requestTitle',
            label: 'Request Title',
            required: true,
            placeholder: 'Brief description of access needed'
          },
          {
            type: 'select',
            name: 'accessType',
            label: 'Access Type',
            required: true,
            options: [
              { value: 'new', label: 'New Access' },
              { value: 'modify', label: 'Modify Existing Access' },
              { value: 'temporary', label: 'Temporary Access' }
            ]
          },
          {
            type: 'multiselect',
            name: 'systemAccess',
            label: 'Systems Requested',
            required: true,
            options: [
              { value: 'network_management', label: 'Network Management System' },
              { value: 'billing_system', label: 'Billing System' },
              { value: 'customer_management', label: 'Customer Management' },
              { value: 'monitoring_tools', label: 'Monitoring Tools' },
              { value: 'financial_reporting', label: 'Financial Reporting' }
            ]
          },
          {
            type: 'select',
            name: 'accessLevel',
            label: 'Access Level',
            required: true,
            options: [
              { value: 'read_only', label: 'Read Only' },
              { value: 'read_write', label: 'Read/Write' },
              { value: 'administrator', label: 'Administrator' }
            ]
          },
          {
            type: 'textarea',
            name: 'businessJustification',
            label: 'Business Justification',
            required: true,
            maxLength: 1000
          },
          {
            type: 'select',
            name: 'duration',
            label: 'Access Duration',
            required: true,
            options: [
              { value: 'temporary', label: 'Temporary (specify end date)' },
              { value: 'permanent', label: 'Permanent' }
            ]
          },
          {
            type: 'date',
            name: 'startDate',
            label: 'Start Date',
            required: true
          }
        ]
      })
    };

    const [formTemplate] = await FormTemplate.findOrCreate({
      where: { templateName: template.templateName },
      defaults: template
    });

    // Create approval config
    await ApprovalConfig.findOrCreate({
      where: { templateId: formTemplate.id },
      defaults: {
        templateId: formTemplate.id,
        approverMode: 'sequential',
        approvers: JSON.stringify([
          {
            userId: approver.id,
            name: approver.username,
            role: approver.role,
            order: 1
          },
          {
            userId: manager.id,
            name: manager.username,
            role: manager.role,
            order: 2
          }
        ])
      }
    });

    logger.info('Form templates seeded successfully');
  } catch (error) {
    logger.error('Form template seeding failed:', error);
    throw error;
  }
}

async function seedNotificationTemplates() {
  try {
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
        emailSubject: 'Request Submitted: {{request_number}}',
        emailBody: 'Your request {{request_number}} has been submitted for approval.',
        smsBody: 'AfriAccess: Your request {{request_number}} has been submitted.',
        whatsappBody: '📝 Your request {{request_number}} has been submitted for approval.',
        inAppTitle: 'Request Submitted',
        inAppMessage: 'Your request {{request_number}} has been submitted.',
        inAppIcon: 'check-circle',
        inAppColor: 'green',
        variables: JSON.stringify([
          { name: 'request_number', type: 'string', required: true },
          { name: 'request_title', type: 'string', required: true }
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
        emailBody: 'Great news! Your request {{request_number}} has been approved.',
        smsBody: 'AfriAccess: Your request {{request_number}} has been approved!',
        whatsappBody: '✅ APPROVED: Your request {{request_number}} has been approved!',
        inAppTitle: 'Request Approved',
        inAppMessage: 'Your request {{request_number}} has been approved.',
        inAppIcon: 'check-circle',
        inAppColor: 'green',
        variables: JSON.stringify([
          { name: 'request_number', type: 'string', required: true },
          { name: 'approver_name', type: 'string', required: true }
        ])
      }
    ];

    for (const template of templates) {
      await NotificationTemplate.findOrCreate({
        where: { key: template.key },
        defaults: template
      });
    }

    logger.info('Notification templates seeded successfully');
  } catch (error) {
    logger.error('Notification template seeding failed:', error);
    throw error;
  }
}

async function seedSampleRequests() {
  try {
    const user = await User.findOne({ where: { role: 'user' } });
    const template = await FormTemplate.findOne({ where: { isActive: true } });

    if (!user || !template) {
      logger.warn('No user or template found for request seeding');
      return;
    }

    const requests = [
      {
        title: 'Network Management System Access',
        templateId: template.id,
        requesterId: user.id,
        status: 'approved',
        priority: 'normal',
        formData: JSON.stringify({
          requestTitle: 'Network Management System Access',
          accessType: 'new',
          systemAccess: ['network_management', 'monitoring_tools'],
          accessLevel: 'read_write',
          businessJustification: 'Need access to monitor network performance and troubleshoot issues.',
          duration: 'permanent',
          startDate: '2025-08-20'
        }),
        submittedAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
        completedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
        currentApprovalLevel: 2,
        totalApprovalLevels: 2
      },
      {
        title: 'Billing System Access Request',
        templateId: template.id,
        requesterId: user.id,
        status: 'approved',
        priority: 'high',
        formData: JSON.stringify({
          requestTitle: 'Billing System Access Request',
          accessType: 'new',
          systemAccess: ['billing_system'],
          accessLevel: 'read_only',
          businessJustification: 'Required for customer support and billing inquiries.',
          duration: 'permanent',
          startDate: '2025-08-21'
        }),
        submittedAt: new Date(Date.now() - 48 * 60 * 60 * 1000),
        completedAt: new Date(Date.now() - 6 * 60 * 60 * 1000),
        currentApprovalLevel: 2,
        totalApprovalLevels: 2
      }
    ];

    for (const requestData of requests) {
      await Request.findOrCreate({
        where: { title: requestData.title },
        defaults: requestData
      });
    }

    logger.info('Sample requests seeded successfully');
  } catch (error) {
    logger.error('Request seeding failed:', error);
    throw error;
  }
}

async function generateSampleQRCodes() {
  try {
    const approvedRequests = await Request.findAll({
      where: { status: 'approved' },
      limit: 2
    });

    for (const request of approvedRequests) {
      if (!request.getQRCodeInfo()) {
        const result = await QRService.generateRequestQR(request.id);
        if (result.success) {
          logger.info(`QR code generated for request ${request.requestNumber}`);
        }
      }
    }

    logger.info('Sample QR codes generated successfully');
  } catch (error) {
    logger.error('QR code generation failed:', error);
    // Don't throw error as this is not critical for basic functionality
  }
}

if (require.main === module) {
  runAllSeeds();
}

module.exports = runAllSeeds;
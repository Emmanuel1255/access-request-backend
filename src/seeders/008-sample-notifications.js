'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    await queryInterface.bulkInsert('notifications', [
      {
        id: 1,
        userId: 5,
        type: 'request_submitted',
        category: 'workflow',
        priority: 'normal',
        title: 'Request Submitted Successfully',
        message: 'Your leave request REQ-00001 has been submitted and is under review.',
        templateKey: 'request_submitted',
        channels: '["in_app", "email"]',
        deliveryStatus: '{"in_app": {"status": "delivered", "timestamp": "' + weekAgo.toISOString() + '"}, "email": {"status": "sent", "timestamp": "' + weekAgo.toISOString() + '"}}',
        recipients: '{"email": "user1@africell.sl"}',
        relatedEntityType: 'request',
        relatedEntityId: 1,
        scheduledFor: null,
        sentAt: weekAgo,
        totalAttempts: 1,
        maxAttempts: 3,
        lastAttemptAt: weekAgo,
        errorLog: '[]',
        metadata: '{"requestNumber": "REQ-00001", "requestTitle": "Annual Leave Request - Summer Vacation"}',
        expiresAt: new Date(weekAgo.getTime() + 14 * 24 * 60 * 60 * 1000),
        createdAt: weekAgo,
        updatedAt: weekAgo
      },
      {
        id: 2,
        userId: 2,
        type: 'approval_required',
        category: 'workflow',
        priority: 'high',
        title: 'Approval Required',
        message: 'Request REQ-00002 requires your approval.',
        templateKey: 'approval_required',
        channels: '["in_app", "email"]',
        deliveryStatus: '{"in_app": {"status": "delivered", "timestamp": "' + yesterday.toISOString() + '"}, "email": {"status": "sent", "timestamp": "' + yesterday.toISOString() + '"}}',
        recipients: '{"email": "manager1@africell.sl"}',
        relatedEntityType: 'request',
        relatedEntityId: 2,
        scheduledFor: null,
        sentAt: yesterday,
        totalAttempts: 1,
        maxAttempts: 3,
        lastAttemptAt: yesterday,
        errorLog: '[]',
        metadata: '{"requestNumber": "REQ-00002", "requestTitle": "New Laptop Request - Development Work"}',
        expiresAt: new Date(yesterday.getTime() + 7 * 24 * 60 * 60 * 1000),
        createdAt: yesterday,
        updatedAt: yesterday
      },
      {
        id: 3,
        userId: 3,
        type: 'approval_required',
        category: 'workflow',
        priority: 'high',
        title: 'Approval Required',
        message: 'Request REQ-00002 requires your approval.',
        templateKey: 'approval_required',
        channels: '["in_app", "email"]',
        deliveryStatus: '{"in_app": {"status": "delivered", "timestamp": "' + new Date(yesterday.getTime() + 8 * 60 * 60 * 1000).toISOString() + '"}, "email": {"status": "sent", "timestamp": "' + new Date(yesterday.getTime() + 8 * 60 * 60 * 1000).toISOString() + '"}}',
        recipients: '{"email": "approver1@africell.sl"}',
        relatedEntityType: 'request',
        relatedEntityId: 2,
        scheduledFor: null,
        sentAt: new Date(yesterday.getTime() + 8 * 60 * 60 * 1000),
        totalAttempts: 1,
        maxAttempts: 3,
        lastAttemptAt: new Date(yesterday.getTime() + 8 * 60 * 60 * 1000),
        errorLog: '[]',
        metadata: '{"requestNumber": "REQ-00002", "requestTitle": "New Laptop Request - Development Work"}',
        expiresAt: new Date(yesterday.getTime() + 7 * 24 * 60 * 60 * 1000),
        createdAt: new Date(yesterday.getTime() + 8 * 60 * 60 * 1000),
        updatedAt: new Date(yesterday.getTime() + 8 * 60 * 60 * 1000)
      }
    ]);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.bulkDelete('notifications', null, {});
  }
};

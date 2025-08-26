'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    await queryInterface.bulkInsert('in_app_notifications', [
      {
        id: 1,
        notificationId: 1,
        userId: 5,
        title: 'Request Submitted Successfully',
        message: 'Your leave request REQ-00001 has been submitted and is under review.',
        type: 'success',
        icon: 'check-circle',
        color: 'green',
        actionUrl: '/requests/1',
        actionText: 'View Request',
        actionData: '{"requestId": 1, "requestNumber": "REQ-00001"}',
        isRead: true,
        readAt: new Date(weekAgo.getTime() + 2 * 60 * 60 * 1000),
        isVisible: true,
        hiddenAt: null,
        isPinned: false,
        pinnedAt: null,
        groupKey: 'request-1',
        relatedEntityType: 'request',
        relatedEntityId: 1,
        expiresAt: new Date(weekAgo.getTime() + 30 * 24 * 60 * 60 * 1000),
        metadata: '{}',
        createdAt: weekAgo,
        updatedAt: new Date(weekAgo.getTime() + 2 * 60 * 60 * 1000)
      },
      {
        id: 2,
        notificationId: 2,
        userId: 2,
        title: 'Approval Required',
        message: 'Request REQ-00002 requires your approval.',
        type: 'approval_required',
        icon: 'clock',
        color: 'yellow',
        actionUrl: '/approvals/2',
        actionText: 'Review & Approve',
        actionData: '{"requestId": 2, "requestNumber": "REQ-00002"}',
        isRead: true,
        readAt: new Date(yesterday.getTime() + 1 * 60 * 60 * 1000),
        isVisible: true,
        hiddenAt: null,
        isPinned: true,
        pinnedAt: new Date(yesterday.getTime() + 1 * 60 * 60 * 1000),
        groupKey: 'request-2',
        relatedEntityType: 'request',
        relatedEntityId: 2,
        expiresAt: new Date(yesterday.getTime() + 30 * 24 * 60 * 60 * 1000),
        metadata: '{}',
        createdAt: yesterday,
        updatedAt: new Date(yesterday.getTime() + 1 * 60 * 60 * 1000)
      },
      {
        id: 3,
        notificationId: 3,
        userId: 3,
        title: 'Approval Required',
        message: 'Request REQ-00002 requires your approval.',
        type: 'approval_required',
        icon: 'clock',
        color: 'yellow',
        actionUrl: '/approvals/2',
        actionText: 'Review & Approve',
        actionData: '{"requestId": 2, "requestNumber": "REQ-00002"}',
        isRead: false,
        readAt: null,
        isVisible: true,
        hiddenAt: null,
        isPinned: false,
        pinnedAt: null,
        groupKey: 'request-2',
        relatedEntityType: 'request',
        relatedEntityId: 2,
        expiresAt: new Date(yesterday.getTime() + 30 * 24 * 60 * 60 * 1000),
        metadata: '{}',
        createdAt: new Date(yesterday.getTime() + 8 * 60 * 60 * 1000),
        updatedAt: new Date(yesterday.getTime() + 8 * 60 * 60 * 1000)
      }
    ]);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.bulkDelete('in_app_notifications', null, {});
  }
};

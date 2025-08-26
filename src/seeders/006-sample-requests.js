'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    await queryInterface.bulkInsert('requests', [
      {
        id: 1,
        requestNumber: 'REQ-00001',
        title: 'Annual Leave Request - Summer Vacation',
        templateId: 1,
        requesterId: 5,
        status: 'approved',
        priority: 'normal',
        formData: JSON.stringify({
          leave_type: 'Annual Leave',
          start_date: '2024-07-15',
          end_date: '2024-07-26',
          reason: 'Family vacation to Europe. Pre-planned trip with non-refundable bookings.',
          emergency_contact: '+1234567999'
        }),
        currentApprovalLevel: 2,
        totalApprovalLevels: 2,
        assignedTo: null,
        dueDate: null,
        estimatedApprovalTime: 48,
        actualApprovalTime: 36,
        submittedAt: weekAgo,
        completedAt: new Date(weekAgo.getTime() + 36 * 60 * 60 * 1000),
        cancelledAt: null,
        cancellationReason: null,
        attachments: '[]',
        tags: '["vacation", "annual-leave"]',
        metadata: '{}',
        qrCodeData: JSON.stringify({
          qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=REQ-00001-ACCESS-CODE-ABC123',
          accessCode: 'ABC123',
          generatedAt: new Date(),
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          isActive: true,
          purpose: 'vacation_access',
          generatedBy: 1
        }),
        createdAt: weekAgo,
        updatedAt: new Date(weekAgo.getTime() + 36 * 60 * 60 * 1000)
      },
      {
        id: 2,
        requestNumber: 'REQ-00002',
        title: 'New Laptop Request - Development Work',
        templateId: 2,
        requesterId: 6,
        status: 'in_review',
        priority: 'high',
        formData: JSON.stringify({
          equipment_type: 'Laptop',
          justification: 'Current laptop is 4 years old and struggling with development workloads. Need more RAM and faster processor for React/Node.js development.',
          preferred_specs: 'Intel i7 or AMD Ryzen 7, 32GB RAM, 1TB SSD, Dedicated Graphics',
          urgency: 'High',
          budget_estimate: 2500
        }),
        currentApprovalLevel: 1,
        totalApprovalLevels: 2,
        assignedTo: 2,
        dueDate: new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000),
        estimatedApprovalTime: 72,
        actualApprovalTime: null,
        submittedAt: yesterday,
        completedAt: null,
        cancelledAt: null,
        cancellationReason: null,
        attachments: '[]',
        tags: '["hardware", "development"]',
        metadata: '{}',
        qrCodeData: null,
        createdAt: yesterday,
        updatedAt: yesterday
      },
      {
        id: 3,
        requestNumber: 'REQ-00003',
        title: 'Office Supplies Purchase Order',
        templateId: 3,
        requesterId: 5,
        status: 'pending',
        priority: 'low',
        formData: JSON.stringify({
          vendor_name: 'Office Depot',
          item_description: 'Monthly office supplies: printer paper, pens, notebooks, folders, etc.',
          quantity: 1,
          unit_price: 150.00,
          total_amount: 150.00,
          delivery_date: '2024-09-15',
          cost_center: 'MARKETING-001'
        }),
        currentApprovalLevel: 0,
        totalApprovalLevels: 2,
        assignedTo: 2,
        dueDate: new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000),
        estimatedApprovalTime: 48,
        actualApprovalTime: null,
        submittedAt: now,
        completedAt: null,
        cancelledAt: null,
        cancellationReason: null,
        attachments: '[]',
        tags: '["supplies", "routine"]',
        metadata: '{}',
        qrCodeData: null,
        createdAt: now,
        updatedAt: now
      }
    ]);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.bulkDelete('requests', null, {});
  }
};

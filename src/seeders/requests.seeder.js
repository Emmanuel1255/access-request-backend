// src/seeders/requests.seeder.js
const { Request, ApprovalChain, RequestComment, FormTemplate, User } = require('../models');
const logger = require('../utils/logger');

class RequestSeeder {
  async createSampleRequests() {
    const users = await User.findAll();
    const templates = await FormTemplate.findAll({ where: { isActive: true } });
    
    if (users.length === 0 || templates.length === 0) {
      logger.warn('No users or templates found for request seeding');
      return;
    }

    const requester = users.find(u => u.role === 'user') || users[0];
    const template = templates[0];

    const sampleRequests = [
      {
        title: 'Network Management System Access',
        templateId: template.id,
        requesterId: requester.id,
        status: 'approved',
        priority: 'normal',
        formData: {
          requestTitle: 'Network Management System Access',
          accessType: 'new',
          systemAccess: ['network_management', 'monitoring_tools'],
          accessLevel: 'read_write',
          businessJustification: 'Need access to monitor network performance and troubleshoot connectivity issues as part of my role as Network Engineer.',
          duration: 'permanent',
          startDate: '2025-08-15',
          supervisorApproval: 'John Doe - IT Manager',
          complianceAcknowledgment: true
        },
        tags: ['network', 'monitoring', 'permanent'],
        submittedAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // 7 days ago
        completedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), // 2 days ago
        actualApprovalTime: 72
      },
      {
        title: 'Temporary Server Room Access',
        templateId: template.id,
        requesterId: requester.id,
        status: 'pending',
        priority: 'high',
        formData: {
          requestTitle: 'Temporary Server Room Access',
          accessType: 'temporary',
          systemAccess: ['server_management'],
          accessLevel: 'maintenance',
          businessJustification: 'Emergency server maintenance required for critical infrastructure.',
          duration: '7_days',
          startDate: new Date().toISOString().split('T')[0],
          supervisorApproval: 'Jane Smith - Operations Manager',
          complianceAcknowledgment: true
        },
        tags: ['server', 'emergency', 'temporary'],
        submittedAt: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 hours ago
        estimatedApprovalTime: 4
      },
      {
        title: 'Data Center Access - New Employee',
        templateId: template.id,
        requesterId: requester.id,
        status: 'draft',
        priority: 'normal',
        formData: {
          requestTitle: 'Data Center Access - New Employee',
          accessType: 'new',
          systemAccess: ['data_center_access'],
          accessLevel: 'read_only',
          businessJustification: 'New employee onboarding requires familiarization with data center operations.',
          duration: 'permanent',
          startDate: '2025-08-20',
          supervisorApproval: 'Pending',
          complianceAcknowledgment: false
        },
        tags: ['onboarding', 'data-center']
      }
    ];

    logger.info('Creating sample requests...');

    for (const requestData of sampleRequests) {
      try {
        const request = await Request.create({
          title: requestData.title,
          templateId: requestData.templateId,
          requesterId: requestData.requesterId,
          status: requestData.status,
          priority: requestData.priority,
          formData: JSON.stringify(requestData.formData),
          tags: JSON.stringify(requestData.tags),
          submittedAt: requestData.submittedAt,
          completedAt: requestData.completedAt,
          actualApprovalTime: requestData.actualApprovalTime,
          estimatedApprovalTime: requestData.estimatedApprovalTime,
          currentApprovalLevel: requestData.status === 'approved' ? 2 : 
                               requestData.status === 'pending' ? 1 : 0,
          totalApprovalLevels: requestData.status !== 'draft' ? 2 : 0
        });

        logger.info(`Created request: ${request.requestNumber} - ${request.title}`);

        // Create approval chain if not draft
        if (requestData.status !== 'draft') {
          const approvers = users.filter(u => ['admin', 'manager'].includes(u.role)).slice(0, 2);
          
          for (const [index, approver] of approvers.entries()) {
            const approvalStatus = requestData.status === 'approved' ? 'approved' :
                                 requestData.status === 'pending' && index === 0 ? 'pending' :
                                 'pending';
            
            await ApprovalChain.create({
                requestId: request.id,
                approverId: approver.id,
                approvalOrder: index + 1,
                approverName: approver.username,
                approverRole: approver.role,
                approverEmail: approver.email,
                status: approvalStatus,
                actionDate: approvalStatus === 'approved' ? 
                  new Date(Date.now() - ((2 - index) * 24 * 60 * 60 * 1000)) : null,
                comments: approvalStatus === 'approved' ? 
                  'Approved - access granted as requested' : null,
                estimatedDuration: approver.role === 'admin' ? 2 : 4,
                actualDuration: approvalStatus === 'approved' ? 
                  (approver.role === 'admin' ? 1 : 3) : null
              });
            }
  
            // Set current assignee for pending requests
            if (requestData.status === 'pending') {
              const pendingApproval = await ApprovalChain.findOne({
                where: { requestId: request.id, status: 'pending' },
                order: [['approvalOrder', 'ASC']]
              });
              
              if (pendingApproval) {
                await request.update({ assignedTo: pendingApproval.approverId });
              }
            }
          }
  
          // Add sample comments
          if (requestData.status !== 'draft') {
            await RequestComment.create({
              requestId: request.id,
              userId: requester.id,
              userName: requester.username,
              userRole: requester.role,
              comment: 'Request submitted for review. Please process at your earliest convenience.',
              commentType: 'general',
              isInternal: false
            });
  
            if (requestData.status === 'approved') {
              const approver = users.find(u => u.role === 'manager');
              await RequestComment.create({
                requestId: request.id,
                userId: approver.id,
                userName: approver.username,
                userRole: approver.role,
                comment: 'Access granted. Please ensure compliance with security policies.',
                commentType: 'approval',
                isInternal: false
              });
            }
          }
  
        } catch (error) {
          logger.error(`Failed to create request ${requestData.title}:`, error.message);
        }
      }
    }
  
    async seedAll() {
      try {
        await this.createSampleRequests();
        logger.info('Request seeding completed successfully!');
      } catch (error) {
        logger.error('Request seeding failed:', error);
        throw error;
      }
    }
  }
  
  module.exports = new RequestSeeder();
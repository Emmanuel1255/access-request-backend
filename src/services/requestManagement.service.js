// src/services/requestManagement.service.js
const { Request, ApprovalChain, RequestComment, RequestAttachment, FormTemplate, User, ApprovalConfig } = require('../models');
const { Op } = require('sequelize');
const FormValidationService = require('./formValidation.service');
const WorkflowSimulationService = require('./workflowSimulation.service');
const DueDateCalculationService = require('./dueDateCalculation.service');
const RequestTimelineService = require('./requestTimeline.service');
const ConditionalApprovalService = require('./conditionalApproval.service');
const logger = require('../utils/logger');

class RequestManagementService {
  /**
   * Create new request
   */
  async createRequest(requestData, userId) {
    try {
      const { templateId, title, formData, priority = 'normal', tags = [], metadata = {} } = requestData;

      // Validate template exists and is active
      const template = await FormTemplate.findOne({
        where: { id: templateId, isActive: true },
        include: [{ model: ApprovalConfig, as: 'approvalConfig' }]
      });

      if (!template) {
        return { success: false, error: 'Template not found or inactive' };
      }

      // Validate form data against template schema
      const schema = template.getFormSchema();
      const validation = FormValidationService.validateFormData(formData, schema);

      if (!validation.valid) {
        return { 
          success: false, 
          error: 'Form data validation failed',
          validationErrors: validation.errors
        };
      }

      // Generate request number first
      const requestNumber = await Request.generateRequestNumber();
      
      // Create request with the generated number
      const request = await Request.create({
        title,
        templateId,
        requesterId: userId,
        priority,
        formData: JSON.stringify(formData),
        tags: JSON.stringify(tags),
        metadata: JSON.stringify(metadata),
        status: 'draft',
        requestNumber // Explicitly set the request number
      });

      logger.info(`Request created: ${request.requestNumber} by user ${userId}`);

      return {
        success: true,
        request: {
          id: request.id,
          requestNumber: request.requestNumber,
          title: request.title,
          status: request.status,
          priority: request.priority,
          createdAt: request.createdAt
        }
      };

    } catch (error) {
      logger.error('Request creation error:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Submit request for approval
   */
  async submitRequest(requestId, userId) {
    try {
      const request = await Request.findOne({
        where: { id: requestId, requesterId: userId },
        include: [
          {
            model: FormTemplate,
            as: 'template',
            include: [{ model: ApprovalConfig, as: 'approvalConfig' }]
          }
        ]
      });

      if (!request) {
        return { success: false, error: 'Request not found or access denied' };
      }

      if (request.status !== 'draft') {
        return { success: false, error: 'Request can only be submitted from draft status' };
      }

      // Re-validate form data
      const schema = request.template.getFormSchema();
      const formData = request.getFormData();
      const validation = FormValidationService.validateFormData(formData, schema);

      if (!validation.valid) {
        return { 
          success: false, 
          error: 'Form data validation failed',
          validationErrors: validation.errors
        };
      }

      // Set up approval workflow
      const workflowResult = await this.setupApprovalWorkflow(request);
      if (!workflowResult.success) {
        return workflowResult;
      }

      // Calculate due date
      const dueDateResult = await DueDateCalculationService.calculateRequestDueDate(requestId);
      const dueDate = dueDateResult.success ? dueDateResult.dueDate : null;

      // Update request status
      await request.update({
        status: 'pending',
        submittedAt: new Date(),
        currentApprovalLevel: 0,
        totalApprovalLevels: workflowResult.totalLevels,
        estimatedApprovalTime: workflowResult.estimatedDuration,
        dueDate: dueDate
      });

      // Evaluate and apply conditional approval logic
      let conditionalResult = { success: false, modifications: [] };
      try {
        const evaluation = await ConditionalApprovalService.evaluateApprovalConditions(requestId);
        if (evaluation && evaluation.success && evaluation.modifications && evaluation.modifications.length > 0) {
          conditionalResult = evaluation;
          await ConditionalApprovalService.applyApprovalModifications(requestId, evaluation.modifications);
          logger.info(`Applied ${evaluation.modifications.length} conditional approval modifications to request ${requestId}`);
        }
      } catch (error) {
        logger.warn('Conditional approval evaluation failed, continuing with standard workflow:', error.message);
      }

      // Start approval process
      const startResult = await this.startApprovalProcess(request);
      if (!startResult.success) {
        return startResult;
      }

      logger.info(`Request submitted: ${request.requestNumber} by user ${userId}`);

      return {
        success: true,
        userId: userId,
        request: {
          id: request.id,
          requestNumber: request.requestNumber,
          title: request.title,
          status: 'pending',
          submittedAt: request.submittedAt,
          estimatedApprovalTime: request.estimatedApprovalTime,
          dueDate: request.dueDate
        },
        workflow: workflowResult.workflow,
        conditionalModifications: conditionalResult?.modifications || []
      };

    } catch (error) {
      logger.error('Request submission error:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Setup approval workflow for request
   */
  async setupApprovalWorkflow(request) {
    try {
      const approvalConfig = request.template.approvalConfig;
      
      if (!approvalConfig) {
        return {
          success: true,
          totalLevels: 0,
          estimatedDuration: 0,
          workflow: []
        };
      }

      const approvers = approvalConfig.getApprovers();
      const approverMode = approvalConfig.approverMode;
      const formData = request.getFormData();

      // Simulate workflow to get estimated duration
      const simulation = await WorkflowSimulationService.simulateWorkflow(
        request.templateId, 
        formData
      );

      const workflow = [];
      let totalEstimatedDuration = 0;

      for (const [index, approver] of approvers.entries()) {
        // Get approver details
        const user = await User.findByPk(approver.userId);
        if (!user || !user.isActive) {
          logger.warn(`Approver ${approver.userId} not found or inactive, skipping`);
          continue;
        }

        const estimatedDuration = this.calculateApprovalDuration(user.role, formData, request.priority);
        
        const approvalChain = await ApprovalChain.create({
          requestId: request.id,
          approverId: user.id,
          approvalOrder: index + 1,
          approverName: user.username,
          approverRole: user.role,
          approverEmail: user.email,
          isParallel: approverMode === 'parallel',
          estimatedDuration,
          status: 'pending'
        });

        workflow.push({
          id: approvalChain.id,
          approverId: user.id,
          approverName: user.username,
          approverRole: user.role,
          order: index + 1,
          estimatedDuration,
          isParallel: approverMode === 'parallel'
        });

        if (approverMode === 'sequential') {
          totalEstimatedDuration += estimatedDuration;
        } else {
          totalEstimatedDuration = Math.max(totalEstimatedDuration, estimatedDuration);
        }
      }

      return {
        success: true,
        totalLevels: workflow.length,
        estimatedDuration: totalEstimatedDuration,
        workflow
      };

    } catch (error) {
      logger.error('Approval workflow setup error:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Start approval process
   */
  async startApprovalProcess(request) {
    try {
      // Get pending approvals for this request
      const pendingApprovals = await ApprovalChain.findAll({
        where: { 
          requestId: request.id, 
          status: 'pending' 
        },
        order: [['approvalOrder', 'ASC']]
      });

      if (pendingApprovals.length === 0) {
        // No approvals needed, auto-approve
        await request.update({
          status: 'approved',
          completedAt: new Date(),
          currentApprovalLevel: request.totalApprovalLevels
        });

        return { success: true, autoApproved: true };
      }

      // Determine which approvals to activate based on mode
      const template = await FormTemplate.findByPk(request.templateId, {
        include: [{ model: ApprovalConfig, as: 'approvalConfig' }]
      });

      const approverMode = template.approvalConfig?.approverMode || 'sequential';
      
      if (approverMode === 'sequential') {
        // Activate only the first approval
        const firstApproval = pendingApprovals[0];
        await this.activateApprovalStep(firstApproval, request);
      } else {
        // Activate all approvals (parallel mode)
        for (const approval of pendingApprovals) {
          await this.activateApprovalStep(approval, request);
        }
      }

      return { success: true, autoApproved: false };

    } catch (error) {
      logger.error('Approval process start error:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Activate individual approval step
   */
  async activateApprovalStep(approvalChain, request) {
    try {
      // Update request assignment
      await request.update({ assignedTo: approvalChain.approverId });

      // Send notification to approver (will be implemented in Sprint 4)
      logger.info(`Approval step activated: Request ${request.requestNumber} assigned to ${approvalChain.approverName}`);

      return { success: true };

    } catch (error) {
      logger.error('Approval step activation error:', error);
      return { success: false, error: error.message };
    }
  }


  /**
   * Process approval action
   */
  async processApproval(requestId, approverId, action, data = {}) {
    try {
      const { comments = '', signatureData = null } = data;

      // Find the approval chain record
      const approvalChain = await ApprovalChain.findOne({
        where: {
          requestId,
          approverId,
          status: 'pending'
        }
      });

      if (!approvalChain) {
        return { success: false, error: 'Approval record not found or already processed' };
      }

      // Get the request
      const request = await Request.findByPk(requestId, {
        include: [
          {
            model: FormTemplate,
            as: 'template',
            include: [{ model: ApprovalConfig, as: 'approvalConfig' }]
          }
        ]
      });

      if (!request) {
        return { success: false, error: 'Request not found' };
      }

      // Validate action
      if (!['approved', 'rejected'].includes(action)) {
        return { success: false, error: 'Invalid approval action' };
      }

      // Calculate actual duration
      const startTime = new Date(approvalChain.createdAt);
      const endTime = new Date();
      const actualDuration = Math.round((endTime - startTime) / (1000 * 60 * 60)); // hours

      // Update approval chain record
      await approvalChain.update({
        status: action,
        comments,
        signatureData,
        signatureApplied: !!signatureData,
        actionDate: endTime,
        actualDuration
      });

      // Add comment if provided
      if (comments) {
        await this.addComment(requestId, approverId, comments, 
          action === 'approved' ? 'approval' : 'rejection');
      }

      // Process workflow progression
      const progressResult = await this.progressWorkflow(request, action);

      // Update SLA metrics if request is completed
      if (progressResult.workflowComplete) {
        await this.updateRequestCompletionMetrics(request);
      }

      logger.info(`Approval processed: Request ${request.requestNumber} ${action} by approver ${approverId}`);

      return {
        success: true,
        action,
        newStatus: progressResult.newStatus,
        workflowComplete: progressResult.workflowComplete,
        nextApprover: progressResult.nextApprover,
        actualDuration,
        slaStatus: this.calculateSLAStatus(approvalChain)
      };

    } catch (error) {
      logger.error('Approval processing error:', error);
      return { success: false, error: error.message };
    }
  }

   /**
   * Update request completion metrics
   */
   async updateRequestCompletionMetrics(request) {
    try {
      const submittedTime = new Date(request.submittedAt);
      const completedTime = new Date();
      const actualApprovalTime = Math.round((completedTime - submittedTime) / (1000 * 60 * 60)); // hours

      await request.update({
        completedAt: completedTime,
        actualApprovalTime
      });

      // Log completion for analytics
      logger.info(`Request ${request.requestNumber} completed`, {
        requestId: request.id,
        actualApprovalTime,
        estimatedApprovalTime: request.estimatedApprovalTime,
        variance: actualApprovalTime - (request.estimatedApprovalTime || 0),
        onTime: request.dueDate ? completedTime <= new Date(request.dueDate) : null
      });

    } catch (error) {
      logger.error('Failed to update completion metrics:', error);
    }
  }

  /**
   * Calculate SLA status for approval
   */
  calculateSLAStatus(approvalChain) {
    if (!approvalChain.estimatedDuration || !approvalChain.actualDuration) {
      return { status: 'unknown' };
    }

    const variance = approvalChain.actualDuration - approvalChain.estimatedDuration;
    const variancePercentage = (variance / approvalChain.estimatedDuration) * 100;

    let status;
    if (variancePercentage <= -10) {
      status = 'ahead_of_schedule';
    } else if (variancePercentage <= 10) {
      status = 'on_time';
    } else if (variancePercentage <= 50) {
      status = 'slightly_delayed';
    } else {
      status = 'significantly_delayed';
    }

    return {
      status,
      variance,
      variancePercentage: Math.round(variancePercentage),
      estimated: approvalChain.estimatedDuration,
      actual: approvalChain.actualDuration
    };
  }

  /**
   * Progress workflow after approval action
   */
  async progressWorkflow(request, lastAction) {
    try {
      if (lastAction === 'rejected') {
        // Request is rejected, complete workflow
        await request.update({
          status: 'rejected',
          completedAt: new Date(),
          assignedTo: null
        });

        // Add system comment
        await this.addSystemComment(request.id, 'Request rejected during approval process');

        return {
          newStatus: 'rejected',
          workflowComplete: true,
          nextApprover: null
        };
      }

      // Check if all required approvals are completed
      const pendingApprovals = await ApprovalChain.findAll({
        where: {
          requestId: request.id,
          status: 'pending'
        },
        order: [['approvalOrder', 'ASC']]
      });

      if (pendingApprovals.length === 0) {
        // All approvals completed, approve request
        await request.update({
          status: 'approved',
          completedAt: new Date(),
          currentApprovalLevel: request.totalApprovalLevels,
          assignedTo: null
        });

        // Add system comment
        await this.addSystemComment(request.id, 'Request approved - all required approvals completed');

        return {
          newStatus: 'approved',
          workflowComplete: true,
          nextApprover: null
        };
      }

      // Check approval mode to determine next steps
      const approverMode = request.template.approvalConfig?.approverMode || 'sequential';
      
      if (approverMode === 'sequential') {
        // Activate next sequential approval
        const nextApproval = pendingApprovals[0];
        await this.activateApprovalStep(nextApproval, request);
        
        // Update request progress
        const completedApprovals = await ApprovalChain.count({
          where: {
            requestId: request.id,
            status: ['approved', 'rejected']
          }
        });

        await request.update({
          status: 'in_review',
          currentApprovalLevel: completedApprovals,
          assignedTo: nextApproval.approverId
        });

        return {
          newStatus: 'in_review',
          workflowComplete: false,
          nextApprover: {
            id: nextApproval.approverId,
            name: nextApproval.approverName,
            role: nextApproval.approverRole,
            estimatedDuration: nextApproval.estimatedDuration
          }
        };
      } else {
        // Parallel mode - just update progress
        const completedApprovals = await ApprovalChain.count({
          where: {
            requestId: request.id,
            status: ['approved', 'rejected']
          }
        });

        await request.update({
          status: 'in_review',
          currentApprovalLevel: completedApprovals
        });

        return {
          newStatus: 'in_review',
          workflowComplete: false,
          nextApprover: null, // Multiple pending in parallel
          parallelApprovals: pendingApprovals.map(approval => ({
            id: approval.approverId,
            name: approval.approverName,
            role: approval.approverRole,
            estimatedDuration: approval.estimatedDuration
          }))
        };
      }

    } catch (error) {
      logger.error('Workflow progression error:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Add system-generated comment
   */
  async addSystemComment(requestId, message, commentType = 'system') {
    try {
      await RequestComment.create({
        requestId,
        userId: null, // System comment
        userName: 'System',
        userRole: 'system',
        comment: message,
        commentType,
        isInternal: false
      });
    } catch (error) {
      logger.error('Failed to add system comment:', error);
    }
  }

  /**
   * Delegate approval to another user
   */
  async delegateApproval(requestId, currentApproverId, delegateToUserId, reason = '') {
    try {
      // Find current approval record
      const approvalChain = await ApprovalChain.findOne({
        where: {
          requestId,
          approverId: currentApproverId,
          status: 'pending'
        }
      });

      if (!approvalChain) {
        return { success: false, error: 'Approval record not found or already processed' };
      }

      // Validate delegate user
      const delegateUser = await User.findByPk(delegateToUserId);
      if (!delegateUser || !delegateUser.isActive) {
        return { success: false, error: 'Delegate user not found or inactive' };
      }

      // Update approval chain with delegation
      await approvalChain.update({
        delegatedTo: delegateToUserId,
        delegationReason: reason,
        status: 'delegated'
      });

      // Create new approval record for delegate
      const newApproval = await ApprovalChain.create({
        requestId,
        approverId: delegateToUserId,
        approvalOrder: approvalChain.approvalOrder,
        approverName: delegateUser.username,
        approverRole: delegateUser.role,
        approverEmail: delegateUser.email,
        isParallel: approvalChain.isParallel,
        estimatedDuration: approvalChain.estimatedDuration,
        status: 'pending'
      });

      // Update request assignment
      const request = await Request.findByPk(requestId);
      await request.update({ assignedTo: delegateToUserId });

      // Add delegation comment
      await this.addComment(requestId, currentApproverId, 
        `Approval delegated to ${delegateUser.username}. Reason: ${reason}`, 'system');

      logger.info(`Approval delegated: Request ${requestId} from ${currentApproverId} to ${delegateToUserId}`);

      return {
        success: true,
        delegatedTo: {
          id: delegateUser.id,
          name: delegateUser.username,
          email: delegateUser.email,
          role: delegateUser.role
        }
      };

    } catch (error) {
      logger.error('Approval delegation error:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Add comment to request
   */
  async addComment(requestId, userId, comment, commentType = 'general', isInternal = false, parentCommentId = null) {
    try {
      const user = await User.findByPk(userId);
      if (!user) {
        return { success: false, error: 'User not found' };
      }

      const requestComment = await RequestComment.create({
        requestId,
        userId,
        userName: user.username,
        userRole: user.role,
        comment,
        commentType,
        isInternal,
        parentCommentId
      });

      logger.info(`Comment added to request ${requestId} by user ${userId}`);

      return {
        success: true,
        comment: {
          id: requestComment.id,
          comment: requestComment.comment,
          commentType: requestComment.commentType,
          userName: requestComment.userName,
          userRole: requestComment.userRole,
          createdAt: requestComment.createdAt,
          isInternal: requestComment.isInternal
        }
      };

    } catch (error) {
      logger.error('Comment creation error:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Withdraw request
   */
  async withdrawRequest(requestId, userId, reason = '') {
    try {
      const request = await Request.findOne({
        where: { 
          id: requestId, 
          requesterId: userId,
          status: ['pending', 'in_review']
        }
      });

      if (!request) {
        return { success: false, error: 'Request not found or cannot be withdrawn' };
      }

      // Cancel all pending approvals
      await ApprovalChain.update(
        { status: 'cancelled' },
        {
          where: {
            requestId,
            status: 'pending'
          }
        }
      );

      // Update request status
      await request.update({
        status: 'withdrawn',
        cancelledAt: new Date(),
        cancellationReason: reason,
        assignedTo: null
      });

      // Add withdrawal comment
      await this.addComment(requestId, userId, 
        `Request withdrawn by requester. Reason: ${reason}`, 'system');

      logger.info(`Request withdrawn: ${request.requestNumber} by user ${userId}`);

      return { success: true };

    } catch (error) {
      logger.error('Request withdrawal error:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Cancel request (admin only)
   */
  async cancelRequest(requestId, adminUserId, reason = '') {
    try {
      const request = await Request.findByPk(requestId);
      if (!request) {
        return { success: false, error: 'Request not found' };
      }

      if (['approved', 'rejected', 'cancelled'].includes(request.status)) {
        return { success: false, error: 'Request cannot be cancelled in current status' };
      }

      // Cancel all pending approvals
      await ApprovalChain.update(
        { status: 'cancelled' },
        {
          where: {
            requestId,
            status: 'pending'
          }
        }
      );

      // Update request status
      await request.update({
        status: 'cancelled',
        cancelledAt: new Date(),
        cancellationReason: reason,
        assignedTo: null
      });

      // Add cancellation comment
      await this.addComment(requestId, adminUserId, 
        `Request cancelled by administrator. Reason: ${reason}`, 'system');

      logger.info(`Request cancelled: ${request.requestNumber} by admin ${adminUserId}`);

      return { success: true };

    } catch (error) {
      logger.error('Request cancellation error:', error);
      return { success: false, error: error.message };
    }
  }

  /**
  * Enhanced request details with comprehensive information
  */
 async getRequestDetails(requestId, userId, userRole) {
   try {
     const request = await Request.findByPk(requestId, {
       include: [
         {
           model: FormTemplate,
           as: 'template',
           attributes: ['id', 'templateName', 'category', 'formSchema']
         },
         {
           model: User,
           as: 'requester',
           attributes: ['id', 'username', 'email', 'role']
         },
         {
           model: User,
           as: 'assignedUser',
           attributes: ['id', 'username', 'email', 'role'],
           required: false
         }
       ]
     });

     if (!request) {
       return { success: false, error: 'Request not found' };
     }

     // Check access permissions
     const hasAccess = this.checkRequestAccess(request, userId, userRole);
     if (!hasAccess) {
       return { success: false, error: 'Access denied' };
     }

     // Get approval chain with enhanced information
     const approvalChain = await ApprovalChain.findAll({
       where: { requestId },
       include: [
         {
           model: User,
           as: 'approver',
           attributes: ['id', 'username', 'email', 'role'],
           required: false
         },
         {
           model: User,
           as: 'delegatedUser',
           attributes: ['id', 'username', 'email', 'role'],
           required: false
         }
       ],
       order: [['approvalOrder', 'ASC']]
     });

     // Get comments with enhanced filtering
     const comments = await RequestComment.findAll({
       where: { 
         requestId,
         ...(userRole !== 'admin' && { isInternal: false })
       },
       include: [
         {
           model: User,
           as: 'user',
           attributes: ['id', 'username', 'role'],
           required: false
         }
       ],
       order: [['createdAt', 'ASC']]
     });

     // Get attachments
     const attachments = await RequestAttachment.findAll({
       where: { 
         requestId,
         ...(userRole !== 'admin' && { isPublic: true })
       },
       include: [
         {
           model: User,
           as: 'uploader',
           attributes: ['id', 'username', 'role'],
           required: false
         }
       ],
       order: [['createdAt', 'ASC']]
     });

     // Calculate SLA metrics
     const slaMetrics = await DueDateCalculationService.calculateSLAMetrics(requestId);

     // Generate workflow simulation for comparison
     let workflowSimulation = null;
     try {
       const simulationResult = await WorkflowSimulationService.simulateWorkflow(
         request.templateId, 
         request.getFormData()
       );
       if (simulationResult.success) {
         workflowSimulation = simulationResult.simulation;
       }
     } catch (error) {
       logger.warn('Failed to generate workflow simulation:', error.message);
     }

     // Build comprehensive response
     const response = {
       success: true,
       request: {
         ...request.toJSON(),
         formData: request.getFormData(),
         tags: request.getTags(),
         metadata: request.getMetadata(),
         progress: request.calculateProgress(),
         isOverdue: request.isOverdue(),
         daysUntilDue: request.getDaysUntilDue(),
         canEdit: request.isEditable() && request.requesterId === userId,
         canWithdraw: request.isWithdrawable() && request.requesterId === userId,
         canDelete: request.isDeletable() && (request.requesterId === userId || userRole === 'admin'),
         slaStatus: this.calculateRequestSLAStatus(request, slaMetrics.success ? slaMetrics.metrics : null)
       },
       approvalChain: approvalChain.map(approval => ({
         ...approval.toJSON(),
         metadata: approval.getMetadata(),
         canApprove: approval.canApprove() && approval.approverId === userId,
         canDelegate: approval.canDelegate() && approval.approverId === userId,
         isOverdue: approval.isOverdue(),
         timeRemaining: approval.getTimeRemaining(),
         slaStatus: this.calculateSLAStatus(approval)
       })),
       comments: comments.map(comment => ({
         ...comment.toJSON(),
         attachments: comment.getAttachments(),
         metadata: comment.getMetadata(),
         canEdit: comment.canEdit(userId),
         isReply: comment.isReply()
       })),
       attachments: attachments.map(attachment => ({
         ...attachment.toJSON(),
         metadata: attachment.getMetadata(),
         fileSizeFormatted: attachment.getFileSizeFormatted(),
         isImage: attachment.isImage(),
         isDocument: attachment.isDocument()
       })),
       slaMetrics: slaMetrics.success ? slaMetrics.metrics : null,
       workflowSimulation
     };

     return response;

   } catch (error) {
     logger.error('Get request details error:', error);
     return { success: false, error: error.message };
   }
 }

  /**
   * Check if user has access to request
   */
  checkRequestAccess(request, userId, userRole) {
    // Admin can access all requests
    if (userRole === 'admin') return true;
    
    // Requester can access their own requests
    if (request.requesterId === userId) return true;
    
    // Assigned approver can access
    if (request.assignedTo === userId) return true;
    
    // Manager can access requests in their department (simplified check)
    if (userRole === 'manager') return true;
    
    return false;
  }

  /**
   * Calculate approval duration based on role and request complexity
   */
  calculateApprovalDuration(role, formData, priority) {
    const baseDurations = {
      'admin': 2,
      'manager': 4,
      'approver': 8,
      'user': 24
    };

    let duration = baseDurations[role] || 24;

    // Adjust for priority
    const priorityMultipliers = {
      'critical': 0.25,
      'urgent': 0.5,
      'high': 0.75,
      'normal': 1.0,
      'low': 1.5
    };

    duration *= priorityMultipliers[priority] || 1.0;

    // Adjust for complexity (simplified)
    if (formData.totalCost && formData.totalCost > 10000) {
      duration *= 1.5;
    }

    if (formData.systemAccess && Array.isArray(formData.systemAccess) && formData.systemAccess.length > 3) {
      duration *= 1.2;
    }

    return Math.round(duration);
  }

  /**
   * Calculate overall request SLA status
   */
  calculateRequestSLAStatus(request, slaMetrics) {
    if (!request.dueDate || !slaMetrics) {
      return { status: 'unknown', message: 'SLA information not available' };
    }

    const now = new Date();
    const dueDate = new Date(request.dueDate);
    const isOverdue = now > dueDate;

    if (request.status === 'approved' || request.status === 'rejected') {
      const completedOnTime = request.completedAt <= dueDate;
      return {
        status: completedOnTime ? 'completed_on_time' : 'completed_late',
        message: completedOnTime ? 'Completed within SLA' : 'Completed after SLA deadline',
        variance: request.completedAt ? Math.round((new Date(request.completedAt) - dueDate) / (1000 * 60 * 60)) : null
      };
    }

    if (isOverdue) {
      const overdueDuration = Math.round((now - dueDate) / (1000 * 60 * 60));
      return {
        status: 'overdue',
        message: `Overdue by ${overdueDuration} hours`,
        overdueDuration
      };
    }

    const timeRemaining = Math.round((dueDate - now) / (1000 * 60 * 60));
    if (timeRemaining <= 4) {
      return {
        status: 'urgent',
        message: `Due in ${timeRemaining} hours`,
        timeRemaining
      };
    } else if (timeRemaining <= 24) {
      return {
        status: 'approaching_due',
        message: `Due in ${timeRemaining} hours`,
        timeRemaining
      };
    }

    return {
      status: 'on_track',
      message: `Due in ${Math.round(timeRemaining / 24)} days`,
      timeRemaining
    };
  }

   /**
   * Enhanced request statistics with performance metrics
   */
   async getRequestStatistics(userId, userRole, timeframe = '30d') {
    try {
      const whereClause = {};
      
      // Apply user-based filtering
      if (userRole !== 'admin') {
        whereClause[Op.or] = [
          { requesterId: userId },
          { assignedTo: userId }
        ];
      }

      // Apply timeframe
      if (timeframe !== 'all') {
        const days = parseInt(timeframe.replace('d', ''));
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - days);
        whereClause.createdAt = { [Op.gte]: startDate };
      }

      const [
        totalRequests,
        draftRequests,
        pendingRequests,
        approvedRequests,
        rejectedRequests,
        cancelledRequests,
        overdueRequests
      ] = await Promise.all([
        Request.count({ where: whereClause }),
        Request.count({ where: { ...whereClause, status: 'draft' } }),
        Request.count({ where: { ...whereClause, status: ['pending', 'in_review'] } }),
        Request.count({ where: { ...whereClause, status: 'approved' } }),
        Request.count({ where: { ...whereClause, status: 'rejected' } }),
        Request.count({ where: { ...whereClause, status: ['cancelled', 'withdrawn'] } }),
        Request.count({ 
          where: { 
            ...whereClause, 
            status: ['pending', 'in_review'],
            dueDate: { [Op.lt]: new Date() }
          } 
        })
      ]);

      // Get performance metrics
      const approvedRequestsWithTimes = await Request.findAll({
        where: { 
          ...whereClause, 
          status: 'approved',
          actualApprovalTime: { [Op.not]: null },
          estimatedApprovalTime: { [Op.not]: null }
        },
        attributes: ['actualApprovalTime', 'estimatedApprovalTime', 'dueDate', 'completedAt']
      });

      let performanceMetrics = {};
      if (approvedRequestsWithTimes.length > 0) {
        const actualTimes = approvedRequestsWithTimes.map(r => r.actualApprovalTime);
        const estimatedTimes = approvedRequestsWithTimes.map(r => r.estimatedApprovalTime);
        const onTimeRequests = approvedRequestsWithTimes.filter(r => 
          r.dueDate && r.completedAt && new Date(r.completedAt) <= new Date(r.dueDate)
        );

        performanceMetrics = {
          avgActualTime: Math.round(actualTimes.reduce((sum, time) => sum + time, 0) / actualTimes.length),
          avgEstimatedTime: Math.round(estimatedTimes.reduce((sum, time) => sum + time, 0) / estimatedTimes.length),
          onTimePercentage: Math.round((onTimeRequests.length / approvedRequestsWithTimes.length) * 100),
          fastestApproval: Math.min(...actualTimes),
          slowestApproval: Math.max(...actualTimes)
        };
      }

      return {
        success: true,
        statistics: {
          totalRequests,
          draftRequests,
          pendingRequests,
          approvedRequests,
          rejectedRequests,
          cancelledRequests,
          overdueRequests,
          approvalRate: totalRequests > 0 ? Math.round((approvedRequests / (approvedRequests + rejectedRequests)) * 100) : 0,
          performance: performanceMetrics,
          slaCompliance: {
            onTimeRequests: approvedRequestsWithTimes.length > 0 ? 
              approvedRequestsWithTimes.filter(r => r.dueDate && r.completedAt && new Date(r.completedAt) <= new Date(r.dueDate)).length : 0,
            totalEvaluated: approvedRequestsWithTimes.length,
            complianceRate: approvedRequestsWithTimes.length > 0 ? performanceMetrics.onTimePercentage : 0
          }
        }
      };

    } catch (error) {
      logger.error('Request statistics error:', error);
      return { success: false, error: error.message };
    }
  }


}

module.exports = new RequestManagementService();
// src/controllers/requests.controller.js
const RequestManagementService = require('../services/requestManagement.service');
const { ResponseHelper, asyncHandler } = require('../utils/helpers');
const { body, validationResult, param, query } = require('express-validator');
const { Request, ApprovalChain, RequestComment, FormTemplate, User } = require('../models');
const { Op } = require('sequelize');
const logger = require('../utils/logger');
const RequestTimelineService = require('../services/requestTimeline.service');
const DueDateCalculationService = require('../services/dueDateCalculation.service');
const WorkflowSimulationService = require('../services/workflowSimulation.service');
const ConditionalApprovalService = require('../services/conditionalApproval.service');
const UnifiedNotificationService = require('../services/unifiedNotification.service');

class RequestsController {
  /**
   * Create new request
   */
  createRequest = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const result = await RequestManagementService.createRequest(req.body, req.user.id);

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400, result.validationErrors);
    }

    return ResponseHelper.success(res, result.request, 'Request created successfully', 201);
  });

  /**
   * Get requests with filtering and pagination
   */
  getRequests = asyncHandler(async (req, res) => {
    const {
      page = 1,
      limit = 10,
      search = '',
      status = '',
      priority = '',
      templateId = '',
      assignedTo = '',
      requester = '',
      dateFrom = '',
      dateTo = '',
      sortBy = 'createdAt',
      sortOrder = 'DESC'
    } = req.query;

    const offset = (parseInt(page) - 1) * parseInt(limit);
    const whereClause = {};

    // Apply role-based filtering
    if (req.user.role !== 'admin') {
      whereClause[Op.or] = [
        { requesterId: req.user.id },
        { assignedTo: req.user.id }
      ];
    }

    // Apply filters
    if (search) {
      whereClause[Op.and] = [
        whereClause[Op.and] || [],
        {
          [Op.or]: [
            { title: { [Op.like]: `%${search}%` } },
            { requestNumber: { [Op.like]: `%${search}%` } }
          ]
        }
      ];
    }

    if (status) {
      if (status.includes(',')) {
        whereClause.status = { [Op.in]: status.split(',') };
      } else {
        whereClause.status = status;
      }
    }

    if (priority) whereClause.priority = priority;
    if (templateId) whereClause.templateId = templateId;
    if (assignedTo) whereClause.assignedTo = assignedTo;
    if (requester) whereClause.requesterId = requester;

    if (dateFrom || dateTo) {
      whereClause.createdAt = {};
      if (dateFrom) whereClause.createdAt[Op.gte] = new Date(dateFrom);
      if (dateTo) whereClause.createdAt[Op.lte] = new Date(dateTo);
    }

    const { count, rows } = await Request.findAndCountAll({
      where: whereClause,
      include: [
        {
          model: FormTemplate,
          as: 'template',
          attributes: ['id', 'templateName', 'category']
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
      ],
      limit: parseInt(limit),
      offset,
      order: [[sortBy, sortOrder.toUpperCase()]],
    });

    const requests = rows.map(request => ({
      ...request.toJSON(),
      progress: request.calculateProgress(),
      isOverdue: request.isOverdue(),
      daysUntilDue: request.getDaysUntilDue(),
      tags: request.getTags(),
      canEdit: request.isEditable() && request.requesterId === req.user.id,
      canWithdraw: request.isWithdrawable() && request.requesterId === req.user.id
    }));

    return ResponseHelper.success(res, {
      requests,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: count,
        pages: Math.ceil(count / parseInt(limit))
      }
    }, 'Requests retrieved successfully');
  });

  /**
   * Get request by ID
   */
  getRequestById = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { requestId } = req.params;

    const result = await RequestManagementService.getRequestDetails(
      requestId,
      req.user.id,
      req.user.role
    );

    if (!result.success) {
      return ResponseHelper.error(res, result.error, result.error === 'Request not found' ? 404 : 403);
    }

    return ResponseHelper.success(res, result, 'Request details retrieved successfully');
  });

  /**
   * Update request (draft only)
   */
  updateRequest = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { requestId } = req.params;
    const { title, formData, priority, tags, metadata } = req.body;

    const request = await Request.findOne({
      where: {
        id: requestId,
        requesterId: req.user.id,
        status: 'draft'
      }
    });

    if (!request) {
      return ResponseHelper.notFound(res, 'Request not found or cannot be edited');
    }

    // Validate form data if provided
    if (formData) {
      const template = await FormTemplate.findByPk(request.templateId);
      const FormValidationService = require('../services/formValidation.service');
      const schema = template.getFormSchema();
      const validation = FormValidationService.validateFormData(formData, schema);

      if (!validation.valid) {
        return ResponseHelper.validationError(res, Object.entries(validation.errors).map(([field, message]) => ({
          field,
          message
        })));
      }
    }

    // Update request
    const updateData = {};
    if (title) updateData.title = title;
    if (formData) updateData.formData = JSON.stringify(formData);
    if (priority) updateData.priority = priority;
    if (tags) updateData.tags = JSON.stringify(tags);
    if (metadata) updateData.metadata = JSON.stringify(metadata);

    await request.update(updateData);

    logger.info(`Request updated: ${request.requestNumber} by user ${req.user.id}`);

    return ResponseHelper.success(res, {
      id: request.id,
      requestNumber: request.requestNumber,
      title: request.title,
      status: request.status,
      updatedAt: request.updatedAt
    }, 'Request updated successfully');
  });

  /**
   * Submit request for approval
   */
  submitRequest = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { requestId } = req.params;

    const result = await RequestManagementService.submitRequest(requestId, req.user.id);
    console.log("Request submitted",result);


    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400, result.validationErrors);
    }

    const notificationResult = await UnifiedNotificationService.sendNotification({
      userId: result.userId,
      type: 'request_submitted',
      channels: ['sms','email'],
      variables: {
          request_number: result.request.requestNumber,
          request_title: result.request.title,
          request_url: '/requests/' + result.request.id,
          priority: 'normal',
          request_id: result.request.id
      },
      priority: 'normal',
      relatedEntityType: 'request',
      relatedEntityId: result.request.id
  });

    if (!notificationResult.success) {
      return ResponseHelper.error(res, notificationResult.error, 400);
    }

    logger.info(`Notification sent: ${notificationResult.notificationId}`);

    return ResponseHelper.success(res, result, 'Request submitted for approval successfully');
  });

  /**
   * Process approval (approve/reject)
   */
  processApproval = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { requestId } = req.params;
    const { action, comments, signatureData } = req.body;

    const result = await RequestManagementService.processApproval(
      requestId,
      req.user.id,
      action,
      { comments, signatureData }
    );

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    logger.info(`Request ${action}: ${requestId} by user ${req.user.id}`);

    return ResponseHelper.success(res, result, `Request ${action} successfully`);
  });

  /**
   * Delegate approval
   */
  delegateApproval = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { requestId } = req.params;
    const { delegateToUserId, reason } = req.body;

    const result = await RequestManagementService.delegateApproval(
      requestId,
      req.user.id,
      delegateToUserId,
      reason
    );

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    logger.info(`Approval delegated: Request ${requestId} by user ${req.user.id}`);

    return ResponseHelper.success(res, result, 'Approval delegated successfully');
  });

  /**
   * Withdraw request
   */
  withdrawRequest = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { requestId } = req.params;
    const { reason } = req.body;

    const result = await RequestManagementService.withdrawRequest(requestId, req.user.id, reason);

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    logger.info(`Request withdrawn: ${requestId} by user ${req.user.id}`);

    return ResponseHelper.success(res, null, 'Request withdrawn successfully');
  });


  /**
   * Cancel request (admin only)
   */
  cancelRequest = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { requestId } = req.params;
    const { reason } = req.body;

    const result = await RequestManagementService.cancelRequest(requestId, req.user.id, reason);

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    logger.info(`Request cancelled: ${requestId} by admin ${req.user.id}`);

    return ResponseHelper.success(res, null, 'Request cancelled successfully');
  });

  /**
   * Add comment to request
   */
  addComment = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { requestId } = req.params;
    const { comment, commentType = 'general', isInternal = false, parentCommentId } = req.body;

    // Check if user has access to the request
    const requestExists = await Request.findOne({
      where: {
        id: requestId,
        [Op.or]: [
          { requesterId: req.user.id },
          { assignedTo: req.user.id },
          ...(req.user.role === 'admin' ? [{}] : [])
        ]
      }
    });

    if (!requestExists) {
      return ResponseHelper.notFound(res, 'Request not found or access denied');
    }

    const result = await RequestManagementService.addComment(
      requestId,
      req.user.id,
      comment,
      commentType,
      isInternal,
      parentCommentId
    );

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    return ResponseHelper.success(res, result.comment, 'Comment added successfully', 201);
  });

  /**
   * Delete request (draft only or admin)
   */
  deleteRequest = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { requestId } = req.params;

    const whereClause = { id: requestId };

    // Non-admin users can only delete their own draft requests
    if (req.user.role !== 'admin') {
      whereClause.requesterId = req.user.id;
      whereClause.status = 'draft';
    }

    const request = await Request.findOne({ where: whereClause });

    if (!request) {
      return ResponseHelper.notFound(res, 'Request not found or cannot be deleted');
    }

    // Check if request can be deleted
    if (!request.isDeletable() && req.user.role !== 'admin') {
      return ResponseHelper.error(res, 'Request cannot be deleted in current status', 400);
    }

    // Delete related records first
    await Promise.all([
      ApprovalChain.destroy({ where: { requestId } }),
      RequestComment.destroy({ where: { requestId } }),
      // RequestAttachment will be handled when we implement file management
    ]);

    // Delete the request
    await request.destroy();

    logger.info(`Request deleted: ${request.requestNumber} by user ${req.user.id}`);

    return ResponseHelper.success(res, null, 'Request deleted successfully');
  });

  /**
   * Get pending approvals for current user
   */
  getPendingApprovals = asyncHandler(async (req, res) => {
    const {
      page = 1,
      limit = 10,
      priority = '',
      templateId = '',
      sortBy = 'createdAt',
      sortOrder = 'ASC'
    } = req.query;

    const offset = (parseInt(page) - 1) * parseInt(limit);
    const whereClause = {
      approverId: req.user.id,
      status: 'pending'
    };

    // Build include clause for request filtering
    const requestWhere = {};
    if (priority) requestWhere.priority = priority;
    if (templateId) requestWhere.templateId = templateId;

    const { count, rows } = await ApprovalChain.findAndCountAll({
      where: whereClause,
      include: [
        {
          model: Request,
          as: 'request',
          where: requestWhere,
          include: [
            {
              model: FormTemplate,
              as: 'template',
              attributes: ['id', 'templateName', 'category']
            },
            {
              model: User,
              as: 'requester',
              attributes: ['id', 'username', 'email', 'role']
            }
          ]
        }
      ],
      limit: parseInt(limit),
      offset,
      order: [[{ model: Request, as: 'request' }, sortBy, sortOrder.toUpperCase()]],
    });

    const approvals = rows.map(approval => ({
      ...approval.toJSON(),
      isOverdue: approval.isOverdue(),
      timeRemaining: approval.getTimeRemaining(),
      request: {
        ...approval.request.toJSON(),
        progress: approval.request.calculateProgress(),
        isOverdue: approval.request.isOverdue(),
        daysUntilDue: approval.request.getDaysUntilDue()
      }
    }));

    return ResponseHelper.success(res, {
      approvals,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: count,
        pages: Math.ceil(count / parseInt(limit))
      }
    }, 'Pending approvals retrieved successfully');
  });

  /**
   * Get request statistics
   */
  getRequestStatistics = asyncHandler(async (req, res) => {
    const { timeframe = '30d' } = req.query;

    const result = await RequestManagementService.getRequestStatistics(
      req.user.id,
      req.user.role,
      timeframe
    );

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    return ResponseHelper.success(res, result.statistics, 'Request statistics retrieved successfully');
  });

  /**
   * Get request timeline/history
   */
  getRequestTimeline = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { requestId } = req.params;

    // Check access to request
    const request = await Request.findByPk(requestId);
    if (!request) {
      return ResponseHelper.notFound(res, 'Request not found');
    }

    const hasAccess = RequestManagementService.checkRequestAccess(request, req.user.id, req.user.role);
    if (!hasAccess) {
      return ResponseHelper.forbidden(res, 'Access denied');
    }

    // Get all timeline events
    const [approvalEvents, commentEvents] = await Promise.all([
      ApprovalChain.findAll({
        where: { requestId },
        attributes: ['id', 'status', 'approverName', 'comments', 'actionDate', 'createdAt'],
        order: [['createdAt', 'ASC']]
      }),
      RequestComment.findAll({
        where: {
          requestId,
          ...(req.user.role !== 'admin' && { isInternal: false })
        },
        attributes: ['id', 'userName', 'comment', 'commentType', 'createdAt'],
        order: [['createdAt', 'ASC']]
      })
    ]);

    // Combine and sort timeline events
    const timeline = [];

    // Add request creation event
    timeline.push({
      id: `request-created-${request.id}`,
      type: 'request_created',
      timestamp: request.createdAt,
      actor: 'System',
      description: 'Request created',
      data: {
        requestNumber: request.requestNumber,
        title: request.title
      }
    });

    // Add submission event if applicable
    if (request.submittedAt) {
      timeline.push({
        id: `request-submitted-${request.id}`,
        type: 'request_submitted',
        timestamp: request.submittedAt,
        actor: 'Requester',
        description: 'Request submitted for approval',
        data: {}
      });
    }

    // Add approval events
    approvalEvents.forEach(approval => {
      if (approval.actionDate) {
        timeline.push({
          id: `approval-${approval.id}`,
          type: 'approval_action',
          timestamp: approval.actionDate,
          actor: approval.approverName,
          description: `Request ${approval.status}`,
          data: {
            status: approval.status,
            comments: approval.comments
          }
        });
      }
    });

    // Add comment events
    commentEvents.forEach(comment => {
      timeline.push({
        id: `comment-${comment.id}`,
        type: 'comment_added',
        timestamp: comment.createdAt,
        actor: comment.userName,
        description: 'Comment added',
        data: {
          comment: comment.comment,
          commentType: comment.commentType
        }
      });
    });

    // Add completion event if applicable
    if (request.completedAt) {
      timeline.push({
        id: `request-completed-${request.id}`,
        type: 'request_completed',
        timestamp: request.completedAt,
        actor: 'System',
        description: `Request ${request.status}`,
        data: {
          finalStatus: request.status
        }
      });
    }

    // Sort timeline by timestamp
    timeline.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

    return ResponseHelper.success(res, {
      requestId,
      timeline,
      totalEvents: timeline.length
    }, 'Request timeline retrieved successfully');
  });

  /**
   * Bulk operations on requests
   */
  bulkOperations = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { operation, requestIds, data = {} } = req.body;

    if (!Array.isArray(requestIds) || requestIds.length === 0) {
      return ResponseHelper.error(res, 'Request IDs array is required', 400);
    }

    // Validate operation
    const allowedOperations = ['cancel', 'change_priority', 'add_tags', 'remove_tags'];
    if (!allowedOperations.includes(operation)) {
      return ResponseHelper.error(res, `Invalid operation: ${operation}`, 400);
    }

    // Only admins can perform bulk operations
    if (req.user.role !== 'admin') {
      return ResponseHelper.forbidden(res, 'Admin access required for bulk operations');
    }

    const results = {
      operation,
      total: requestIds.length,
      successful: 0,
      failed: 0,
      results: []
    };

    for (const requestId of requestIds) {
      try {
        let result = null;

        switch (operation) {
          case 'cancel':
            const cancelResult = await RequestManagementService.cancelRequest(
              requestId,
              req.user.id,
              data.reason || 'Bulk cancellation'
            );
            if (cancelResult.success) {
              result = { requestId, status: 'cancelled' };
            } else {
              throw new Error(cancelResult.error);
            }
            break;

          case 'change_priority':
            if (!data.priority) {
              throw new Error('Priority is required for change_priority operation');
            }
            await Request.update(
              { priority: data.priority },
              { where: { id: requestId } }
            );
            result = { requestId, status: 'priority_changed', newPriority: data.priority };
            break;

          case 'add_tags':
            if (!data.tags || !Array.isArray(data.tags)) {
              throw new Error('Tags array is required for add_tags operation');
            }
            const request = await Request.findByPk(requestId);
            if (request) {
              const currentTags = request.getTags();
              const newTags = [...new Set([...currentTags, ...data.tags])];
              await request.update({ tags: JSON.stringify(newTags) });
              result = { requestId, status: 'tags_added', newTags };
            }
            break;

          case 'remove_tags':
            if (!data.tags || !Array.isArray(data.tags)) {
              throw new Error('Tags array is required for remove_tags operation');
            }
            const requestToUpdate = await Request.findByPk(requestId);
            if (requestToUpdate) {
              const currentTags = requestToUpdate.getTags();
              const newTags = currentTags.filter(tag => !data.tags.includes(tag));
              await requestToUpdate.update({ tags: JSON.stringify(newTags) });
              result = { requestId, status: 'tags_removed', newTags };
            }
            break;
        }

        results.results.push(result);
        results.successful++;

      } catch (error) {
        results.results.push({
          requestId,
          status: 'error',
          error: error.message
        });
        results.failed++;
      }
    }

    logger.info(`Bulk operation ${operation} completed by ${req.user.username}: ${results.successful}/${results.total} successful`);

    return ResponseHelper.success(res, results, `Bulk ${operation} operation completed`);
  });

  /**
 * Get comprehensive request timeline
 */
  getRequestTimeline = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { requestId } = req.params;
    const {
      includeSystemEvents = true,
      includeInternalComments = false,
      format = 'json'
    } = req.query;

    // Check access to request
    const request = await Request.findByPk(requestId);
    if (!request) {
      return ResponseHelper.notFound(res, 'Request not found');
    }

    const hasAccess = RequestManagementService.checkRequestAccess(request, req.user.id, req.user.role);
    if (!hasAccess) {
      return ResponseHelper.forbidden(res, 'Access denied');
    }

    const options = {
      includeSystemEvents: includeSystemEvents === 'true',
      includeInternalComments: includeInternalComments === 'true' && req.user.role === 'admin',
      userRole: req.user.role
    };

    if (format === 'json') {
      const result = await RequestTimelineService.generateTimeline(requestId, options);

      if (!result.success) {
        return ResponseHelper.error(res, result.error, 400);
      }

      return ResponseHelper.success(res, result.timeline, 'Request timeline retrieved successfully');
    } else {
      // Export timeline in requested format
      const result = await RequestTimelineService.exportTimeline(requestId, format, options);

      if (!result.success) {
        return ResponseHelper.error(res, result.error, 400);
      }

      // Set appropriate headers based on format
      switch (format.toLowerCase()) {
        case 'csv':
          res.setHeader('Content-Type', 'text/csv');
          res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
          return res.send(result.data);

        case 'html':
          res.setHeader('Content-Type', 'text/html');
          return res.send(result.data);

        default:
          return ResponseHelper.error(res, 'Unsupported export format', 400);
      }
    }
  });

  /**
   * Get request SLA metrics and due date information
   */
  getRequestSLAMetrics = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { requestId } = req.params;

    // Check access to request
    const request = await Request.findByPk(requestId);
    if (!request) {
      return ResponseHelper.notFound(res, 'Request not found');
    }

    const hasAccess = RequestManagementService.checkRequestAccess(request, req.user.id, req.user.role);
    if (!hasAccess) {
      return ResponseHelper.forbidden(res, 'Access denied');
    }

    const result = await DueDateCalculationService.calculateSLAMetrics(requestId);

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    return ResponseHelper.success(res, result.metrics, 'SLA metrics retrieved successfully');
  });

  /**
   * Recalculate request due date
   */
  recalculateRequestDueDate = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { requestId } = req.params;

    // Only admin or manager can recalculate due dates
    if (!['admin', 'manager'].includes(req.user.role)) {
      return ResponseHelper.forbidden(res, 'Insufficient permissions');
    }

    const result = await DueDateCalculationService.recalculateRequestDueDate(requestId);

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    logger.info(`Due date recalculated for request ${requestId} by ${req.user.username}`);

    return ResponseHelper.success(res, {
      requestId,
      newDueDate: result.newDueDate
    }, 'Due date recalculated successfully');
  });

  /**
   * Get upcoming due dates dashboard
   */
  getUpcomingDueDates = asyncHandler(async (req, res) => {
    const { assignedTo, priority } = req.query;

    const filters = {};

    // Role-based filtering
    if (req.user.role !== 'admin') {
      filters.assignedTo = req.user.id;
    } else if (assignedTo) {
      filters.assignedTo = assignedTo;
    }

    if (priority) {
      filters.priority = priority;
    }

    const result = await DueDateCalculationService.getUpcomingDueDates(filters);

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    return ResponseHelper.success(res, result.dueDates, 'Upcoming due dates retrieved successfully', 200, {
      summary: result.summary
    });
  });

  /**
   * Simulate workflow for a template
   */
  simulateWorkflow = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { templateId } = req.params;
    const { formData = {}, scenarios = [] } = req.body;

    // Check if template exists
    const template = await FormTemplate.findByPk(templateId);
    if (!template) {
      return ResponseHelper.notFound(res, 'Template not found');
    }

    let result;

    if (scenarios.length > 0) {
      // Test multiple scenarios
      result = await WorkflowSimulationService.testWorkflowScenarios(templateId, scenarios);
    } else {
      // Single simulation
      result = await WorkflowSimulationService.simulateWorkflow(templateId, formData);
    }

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    return ResponseHelper.success(res, result, 'Workflow simulation completed successfully');
  });

  /**
   * Evaluate conditional approval rules
   */
  evaluateConditionalApproval = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { requestId } = req.params;

    // Only admin can evaluate conditional approvals
    if (req.user.role !== 'admin') {
      return ResponseHelper.forbidden(res, 'Admin access required');
    }

    const result = await ConditionalApprovalService.evaluateApprovalConditions(requestId);

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    return ResponseHelper.success(res, result, 'Conditional approval evaluation completed');
  });

  /**
   * Apply conditional approval modifications
   */
  applyConditionalApproval = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { requestId } = req.params;
    const { modifications } = req.body;

    // Only admin can apply conditional approvals
    if (req.user.role !== 'admin') {
      return ResponseHelper.forbidden(res, 'Admin access required');
    }

    const result = await ConditionalApprovalService.applyApprovalModifications(requestId, modifications);

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    logger.info(`Conditional approval modifications applied to request ${requestId} by ${req.user.username}`);

    return ResponseHelper.success(res, result, 'Conditional approval modifications applied successfully');
  });

  /**
   * Compare timelines between multiple requests
   */
  compareRequestTimelines = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { requestIds } = req.body;

    if (!Array.isArray(requestIds) || requestIds.length < 2) {
      return ResponseHelper.error(res, 'At least 2 request IDs required for comparison', 400);
    }

    if (requestIds.length > 10) {
      return ResponseHelper.error(res, 'Maximum 10 requests can be compared at once', 400);
    }

    // Check access to all requests
    for (const requestId of requestIds) {
      const request = await Request.findByPk(requestId);
      if (!request) {
        return ResponseHelper.notFound(res, `Request ${requestId} not found`);
      }

      const hasAccess = RequestManagementService.checkRequestAccess(request, req.user.id, req.user.role);
      if (!hasAccess) {
        return ResponseHelper.forbidden(res, `Access denied to request ${requestId}`);
      }
    }

    const result = await RequestTimelineService.compareTimelines(requestIds, {
      includeSystemEvents: true,
      includeInternalComments: req.user.role === 'admin',
      userRole: req.user.role
    });

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    return ResponseHelper.success(res, result.comparison, 'Timeline comparison completed successfully');
  });

  /**
   * Get advanced request analytics
   */
  getAdvancedRequestAnalytics = asyncHandler(async (req, res) => {
    const {
      timeframe = '30d',
      groupBy = 'status',
      templateId,
      priority,
      assignedTo
    } = req.query;

    // Only managers and admins can access advanced analytics
    if (!['admin', 'manager'].includes(req.user.role)) {
      return ResponseHelper.forbidden(res, 'Manager or admin access required');
    }

    const whereClause = {};

    // Apply user-based filtering for non-admins
    if (req.user.role !== 'admin') {
      whereClause[Op.or] = [
        { requesterId: req.user.id },
        { assignedTo: req.user.id }
      ];
    }

    // Apply filters
    if (templateId) whereClause.templateId = templateId;
    if (priority) whereClause.priority = priority;
    if (assignedTo && req.user.role === 'admin') whereClause.assignedTo = assignedTo;

    // Apply timeframe
    if (timeframe !== 'all') {
      const days = parseInt(timeframe.replace('d', ''));
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);
      whereClause.createdAt = { [Op.gte]: startDate };
    }

    try {
      const analytics = {};

      // Basic statistics
      const [
        totalRequests,
        pendingRequests,
        approvedRequests,
        rejectedRequests,
        overdueRequests
      ] = await Promise.all([
        Request.count({ where: whereClause }),
        Request.count({ where: { ...whereClause, status: ['pending', 'in_review'] } }),
        Request.count({ where: { ...whereClause, status: 'approved' } }),
        Request.count({ where: { ...whereClause, status: 'rejected' } }),
        Request.count({
          where: {
            ...whereClause,
            status: ['pending', 'in_review'],
            dueDate: { [Op.lt]: new Date() }
          }
        })
      ]);

      analytics.summary = {
        totalRequests,
        pendingRequests,
        approvedRequests,
        rejectedRequests,
        overdueRequests,
        approvalRate: totalRequests > 0 ? Math.round((approvedRequests / (approvedRequests + rejectedRequests)) * 100) : 0
      };

      // Group by analysis
      let groupByQuery = {};
      switch (groupBy) {
        case 'status':
          groupByQuery = {
            attributes: [
              'status',
              [Request.sequelize.fn('COUNT', '*'), 'count']
            ],
            group: ['status']
          };
          break;
        case 'priority':
          groupByQuery = {
            attributes: [
              'priority',
              [Request.sequelize.fn('COUNT', '*'), 'count']
            ],
            group: ['priority']
          };
          break;
        case 'template':
          groupByQuery = {
            attributes: [
              'templateId',
              [Request.sequelize.fn('COUNT', '*'), 'count']
            ],
            include: [{
              model: FormTemplate,
              as: 'template',
              attributes: ['templateName', 'category']
            }],
            group: ['templateId', 'template.id', 'template.templateName', 'template.category']
          };
          break;
        case 'assignee':
          groupByQuery = {
            attributes: [
              'assignedTo',
              [Request.sequelize.fn('COUNT', '*'), 'count']
            ],
            include: [{
              model: User,
              as: 'assignedUser',
              attributes: ['username', 'role'],
              required: false
            }],
            group: ['assignedTo', 'assignedUser.id', 'assignedUser.username', 'assignedUser.role']
          };
          break;
      }

      const groupedData = await Request.findAll({
        where: whereClause,
        ...groupByQuery,
        raw: false
      });

      analytics.groupedData = groupedData.map(item => {
        const data = item.toJSON();
        return {
          category: data[groupBy] || 'Unassigned',
          count: parseInt(data.count),
          percentage: totalRequests > 0 ? Math.round((parseInt(data.count) / totalRequests) * 100) : 0,
          details: groupBy === 'template' ? data.template :
            groupBy === 'assignee' ? data.assignedUser : null
        };
      });

      // Performance metrics
      const performanceData = await Request.findAll({
        where: {
          ...whereClause,
          status: 'approved',
          actualApprovalTime: { [Op.not]: null }
        },
        attributes: ['actualApprovalTime', 'estimatedApprovalTime', 'priority', 'templateId']
      });

      if (performanceData.length > 0) {
        const actualTimes = performanceData.map(r => r.actualApprovalTime);
        const estimatedTimes = performanceData.map(r => r.estimatedApprovalTime).filter(t => t !== null);

        analytics.performance = {
          averageActualTime: Math.round(actualTimes.reduce((sum, time) => sum + time, 0) / actualTimes.length),
          averageEstimatedTime: estimatedTimes.length > 0 ?
            Math.round(estimatedTimes.reduce((sum, time) => sum + time, 0) / estimatedTimes.length) : null,
          fastestApproval: Math.min(...actualTimes),
          slowestApproval: Math.max(...actualTimes),
          onTimePercentage: estimatedTimes.length > 0 ?
            Math.round((performanceData.filter(r => r.actualApprovalTime <= r.estimatedApprovalTime).length / performanceData.length) * 100) : null
        };
      }

      // Trend analysis (last 30 days)
      const trendData = await Request.findAll({
        where: {
          ...whereClause,
          createdAt: { [Op.gte]: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
        },
        attributes: [
          [Request.sequelize.fn('DATE', Request.sequelize.col('createdAt')), 'date'],
          [Request.sequelize.fn('COUNT', '*'), 'count']
        ],
        group: [Request.sequelize.fn('DATE', Request.sequelize.col('createdAt'))],
        order: [[Request.sequelize.fn('DATE', Request.sequelize.col('createdAt')), 'ASC']],
        raw: true
      });

      analytics.trends = trendData.map(item => ({
        date: item.date,
        count: parseInt(item.count)
      }));

      return ResponseHelper.success(res, analytics, 'Advanced analytics retrieved successfully');

    } catch (error) {
      logger.error('Advanced analytics error:', error);
      return ResponseHelper.error(res, 'Failed to retrieve analytics', 500);
    }
  });

  /**
   * Get request bottleneck analysis
   */
  getRequestBottlenecks = asyncHandler(async (req, res) => {
    const { timeframe = '30d' } = req.query;

    // Only managers and admins can access bottleneck analysis
    if (!['admin', 'manager'].includes(req.user.role)) {
      return ResponseHelper.forbidden(res, 'Manager or admin access required');
    }

    try {
      const whereClause = {};

      // Apply timeframe
      if (timeframe !== 'all') {
        const days = parseInt(timeframe.replace('d', ''));
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - days);
        whereClause.createdAt = { [Op.gte]: startDate };
      }

      const bottlenecks = {
        slowApprovers: [],
        overdueRequests: [],
        longChains: [],
        templateIssues: []
      };

      // Find slow approvers
      const slowApprovers = await ApprovalChain.findAll({
        where: {
          status: ['approved', 'rejected'],
          actualDuration: { [Op.gt]: 48 } // More than 48 hours
        },
        attributes: [
          'approverId',
          'approverName',
          [ApprovalChain.sequelize.fn('AVG', ApprovalChain.sequelize.col('actualDuration')), 'avgDuration'],
          [ApprovalChain.sequelize.fn('COUNT', '*'), 'count']
        ],
        group: ['approverId', 'approverName'],
        having: ApprovalChain.sequelize.literal('COUNT(*) >= 3'),
        order: [[ApprovalChain.sequelize.fn('AVG', ApprovalChain.sequelize.col('actualDuration')), 'DESC']],
        limit: 10,
        raw: true
      });

      bottlenecks.slowApprovers = slowApprovers.map(approver => ({
        id: approver.approverId,
        name: approver.approverName,
        averageDuration: Math.round(parseFloat(approver.avgDuration)),
        requestCount: parseInt(approver.count),
        severity: parseFloat(approver.avgDuration) > 96 ? 'high' : 'medium'
      }));

      // Find overdue requests
      const overdueRequests = await Request.findAll({
        where: {
          ...whereClause,
          status: ['pending', 'in_review'],
          dueDate: { [Op.lt]: new Date() }
        },
        include: [
          {
            model: FormTemplate,
            as: 'template',
            attributes: ['templateName', 'category']
          },
          {
            model: User,
            as: 'assignedUser',
            attributes: ['username', 'role'],
            required: false
          }
        ],
        order: [['dueDate', 'ASC']],
        limit: 20
      });

      bottlenecks.overdueRequests = overdueRequests.map(request => {
        const daysOverdue = Math.ceil((new Date() - new Date(request.dueDate)) / (1000 * 60 * 60 * 24));
        return {
          id: request.id,
          requestNumber: request.requestNumber,
          title: request.title,
          daysOverdue,
          assignedTo: request.assignedUser ? request.assignedUser.username : 'Unassigned',
          template: request.template.templateName,
          priority: request.priority,
          severity: daysOverdue > 7 ? 'high' : daysOverdue > 3 ? 'medium' : 'low'
        };
      });

      // Find long approval chains
      const longChains = await Request.findAll({
        where: {
          ...whereClause,
          totalApprovalLevels: { [Op.gte]: 5 }
        },
        include: [
          {
            model: FormTemplate,
            as: 'template',
            attributes: ['templateName', 'category']
          }
        ],
        attributes: [
          'templateId',
          [Request.sequelize.fn('AVG', Request.sequelize.col('totalApprovalLevels')), 'avgLevels'],
          [Request.sequelize.fn('AVG', Request.sequelize.col('actualApprovalTime')), 'avgDuration'],
          [Request.sequelize.fn('COUNT', '*'), 'count']
        ],
        group: ['templateId', 'template.id', 'template.templateName', 'template.category'],
        having: Request.sequelize.literal('COUNT(*) >= 3'),
        order: [[Request.sequelize.fn('AVG', Request.sequelize.col('totalApprovalLevels')), 'DESC']],
        raw: false
      });

      bottlenecks.longChains = longChains.map(chain => {
        const data = chain.toJSON();
        return {
          templateId: data.templateId,
          templateName: data.template.templateName,
          category: data.template.category,
          averageLevels: Math.round(parseFloat(data.avgLevels)),
          averageDuration: data.avgDuration ? Math.round(parseFloat(data.avgDuration)) : null,
          requestCount: parseInt(data.count),
          severity: parseFloat(data.avgLevels) > 7 ? 'high' : 'medium'
        };
      });

      // Find templates with issues
      const templateIssues = await Request.findAll({
        where: {
          ...whereClause,
          status: 'rejected'
        },
        include: [
          {
            model: FormTemplate,
            as: 'template',
            attributes: ['templateName', 'category']
          }
        ],
        attributes: [
          'templateId',
          [Request.sequelize.fn('COUNT', '*'), 'rejectedCount']
        ],
        group: ['templateId', 'template.id', 'template.templateName', 'template.category'],
        having: Request.sequelize.literal('COUNT(*) >= 2'),
        order: [[Request.sequelize.fn('COUNT', '*'), 'DESC']],
        raw: false
      });

      for (const issue of templateIssues) {
        const data = issue.toJSON();
        const totalForTemplate = await Request.count({
          where: { ...whereClause, templateId: data.templateId }
        });

        const rejectionRate = (parseInt(data.rejectedCount) / totalForTemplate) * 100;

        bottlenecks.templateIssues.push({
          templateId: data.templateId,
          templateName: data.template.templateName,
          category: data.template.category,
          rejectedCount: parseInt(data.rejectedCount),
          totalRequests: totalForTemplate,
          rejectionRate: Math.round(rejectionRate),
          severity: rejectionRate > 30 ? 'high' : rejectionRate > 15 ? 'medium' : 'low'
        });
      }

      return ResponseHelper.success(res, bottlenecks, 'Bottleneck analysis completed successfully');

    } catch (error) {
      logger.error('Bottleneck analysis error:', error);
      return ResponseHelper.error(res, 'Failed to analyze bottlenecks', 500);
    }
  });

  /**
   * Bulk recalculate due dates
   */
  bulkRecalculateDueDates = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    // Only admin can bulk recalculate
    if (req.user.role !== 'admin') {
      return ResponseHelper.forbidden(res, 'Admin access required');
    }

    const { templateId, priority, status } = req.body;

    const filters = {};
    if (templateId) filters.templateId = templateId;
    if (priority) filters.priority = priority;
    if (status) filters.status = status;

    const result = await DueDateCalculationService.bulkRecalculateDueDates(filters);

    if (!result.success) {
      return ResponseHelper.error(res, result.error, 400);
    }

    logger.info(`Bulk due date recalculation completed by ${req.user.username}: ${result.results.successful}/${result.results.total} successful`);

    return ResponseHelper.success(res, result.results, 'Bulk due date recalculation completed');
  });
}

// Validation rules
const requestIdValidation = [
  param('requestId').isInt().withMessage('Valid request ID is required'),
];

const createRequestValidation = [
  body('templateId').isInt().withMessage('Valid template ID is required'),
  body('title').isLength({ min: 3, max: 255 }).withMessage('Title must be 3-255 characters'),
  body('formData').isObject().withMessage('Form data must be an object'),
  body('priority').optional().isIn(['low', 'normal', 'high', 'urgent', 'critical']).withMessage('Invalid priority'),
  body('tags').optional().isArray().withMessage('Tags must be an array'),
  body('metadata').optional().isObject().withMessage('Metadata must be an object'),
];

const updateRequestValidation = [
  ...requestIdValidation,
  body('title').optional().isLength({ min: 3, max: 255 }).withMessage('Title must be 3-255 characters'),
  body('formData').optional().isObject().withMessage('Form data must be an object'),
  body('priority').optional().isIn(['low', 'normal', 'high', 'urgent', 'critical']).withMessage('Invalid priority'),
  body('tags').optional().isArray().withMessage('Tags must be an array'),
  body('metadata').optional().isObject().withMessage('Metadata must be an object'),
];

const processApprovalValidation = [
  ...requestIdValidation,
  body('action').isIn(['approved', 'rejected']).withMessage('Action must be approved or rejected'),
  body('comments').optional().isLength({ max: 2000 }).withMessage('Comments must be less than 2000 characters'),
  body('signatureData').optional().isString().withMessage('Signature data must be a string'),
];

const delegateApprovalValidation = [
  ...requestIdValidation,
  body('delegateToUserId').isInt().withMessage('Valid delegate user ID is required'),
  body('reason').optional().isLength({ max: 500 }).withMessage('Reason must be less than 500 characters'),
];

const withdrawRequestValidation = [
  ...requestIdValidation,
  body('reason').optional().isLength({ max: 500 }).withMessage('Reason must be less than 500 characters'),
];

const cancelRequestValidation = [
  ...requestIdValidation,
  body('reason').isLength({ min: 1, max: 500 }).withMessage('Reason is required and must be less than 500 characters'),
];

const addCommentValidation = [
  ...requestIdValidation,
  body('comment').isLength({ min: 1, max: 2000 }).withMessage('Comment must be 1-2000 characters'),
  body('commentType').optional().isIn(['general', 'approval', 'rejection', 'clarification', 'system', 'escalation']).withMessage('Invalid comment type'),
  body('isInternal').optional().isBoolean().withMessage('isInternal must be a boolean'),
  body('parentCommentId').optional().isInt().withMessage('Valid parent comment ID required'),
];

const bulkOperationsValidation = [
  body('operation').isIn(['cancel', 'change_priority', 'add_tags', 'remove_tags']).withMessage('Invalid operation'),
  body('requestIds').isArray({ min: 1 }).withMessage('Request IDs array is required'),
  body('data').optional().isObject().withMessage('Data must be an object'),
];

// Add validation rules for new endpoints
const simulateWorkflowValidation = [
  param('templateId').isInt().withMessage('Valid template ID is required'),
  body('formData').optional().isObject().withMessage('Form data must be an object'),
  body('scenarios').optional().isArray().withMessage('Scenarios must be an array'),
];

const conditionalApprovalValidation = [
  ...requestIdValidation,
  body('modifications').optional().isArray().withMessage('Modifications must be an array'),
];

const compareTimelinesValidation = [
  body('requestIds').isArray({ min: 2, max: 10 }).withMessage('2-10 request IDs required'),
  body('requestIds.*').isInt().withMessage('All request IDs must be integers'),
];

const bulkRecalculateValidation = [
  body('templateId').optional().isInt().withMessage('Template ID must be an integer'),
  body('priority').optional().isIn(['low', 'normal', 'high', 'urgent', 'critical']).withMessage('Invalid priority'),
  body('status').optional().isIn(['pending', 'in_review']).withMessage('Invalid status')
];

// Create an instance of the controller
const requestsController = new RequestsController();

// Export the controller methods and validations
module.exports = {
  // Export controller methods
  ...requestsController,

  // Export validations
  requestIdValidation,
  createRequestValidation,
  updateRequestValidation,
  processApprovalValidation,
  delegateApprovalValidation,
  withdrawRequestValidation,
  cancelRequestValidation,
  addCommentValidation,
  bulkOperationsValidation,
  simulateWorkflowValidation,
  conditionalApprovalValidation,
  compareTimelinesValidation,
  bulkRecalculateValidation
};
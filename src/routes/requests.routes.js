// src/routes/requests.routes.js (Enhanced for Sprint 3 Week 2)
// Add these new routes to your existing requests.routes.js file

const express = require('express');
const requestsController = require('../controllers/requests.controller');
const {
  requestIdValidation,
  createRequestValidation,
  updateRequestValidation,
  processApprovalValidation,
  delegateApprovalValidation,
  withdrawRequestValidation,
  cancelRequestValidation,
  addCommentValidation,
  bulkOperationsValidation,
  // New validation rules for Sprint 3 Week 2
  simulateWorkflowValidation,
  conditionalApprovalValidation,
  compareTimelinesValidation,
  bulkRecalculateValidation
} = require('../controllers/requests.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { requireAdmin, requireApprover, requireManager } = require('../middleware/rbac.middleware');

const router = express.Router();

// All routes require authentication
router.use(authenticateToken);

// Existing routes (keep all your current routes)
router.get('/', requestsController.getRequests);
router.post('/', createRequestValidation, requestsController.createRequest);
router.get('/statistics', requestsController.getRequestStatistics);
router.get('/pending-approvals', requestsController.getPendingApprovals);

// Individual request routes
router.get('/:requestId', requestIdValidation, requestsController.getRequestById);
router.put('/:requestId', updateRequestValidation, requestsController.updateRequest);
router.delete('/:requestId', requestIdValidation, requestsController.deleteRequest);

// Request lifecycle routes
router.post('/:requestId/submit', requestIdValidation, requestsController.submitRequest);
router.post('/:requestId/withdraw', withdrawRequestValidation, requestsController.withdrawRequest);
router.post('/:requestId/cancel', requireAdmin, cancelRequestValidation, requestsController.cancelRequest);

// Approval routes
router.post('/:requestId/approve', requireApprover, processApprovalValidation, requestsController.processApproval);
router.post('/:requestId/delegate', requireApprover, delegateApprovalValidation, requestsController.delegateApproval);

// Comment routes
router.post('/:requestId/comments', addCommentValidation, requestsController.addComment);

// Bulk operations (admin only)
router.post('/bulk', requireAdmin, bulkOperationsValidation, requestsController.bulkOperations);

// Timeline and History Routes
router.get('/:requestId/timeline', 
  requestIdValidation, 
  requestsController.getRequestTimeline
);

router.get('/:requestId/sla-metrics', 
  requestIdValidation, 
  requestsController.getRequestSLAMetrics
);

router.post('/compare-timelines', 
  compareTimelinesValidation, 
  requestsController.compareRequestTimelines
);

// Due Date Management Routes
router.get('/due-dates/upcoming', 
  requestsController.getUpcomingDueDates
);

router.post('/:requestId/recalculate-due-date', 
  requireManager,
  requestIdValidation, 
  requestsController.recalculateRequestDueDate
);

router.post('/due-dates/bulk-recalculate', 
  requireAdmin,
  bulkRecalculateValidation, 
  requestsController.bulkRecalculateDueDates
);

// Workflow Analysis Routes
router.post('/templates/:templateId/simulate-workflow', 
  requireManager,
  simulateWorkflowValidation, 
  requestsController.simulateWorkflow
);

router.get('/:requestId/conditional-approval/evaluate', 
  requireAdmin,
  requestIdValidation, 
  requestsController.evaluateConditionalApproval
);

router.post('/:requestId/conditional-approval/apply', 
  requireAdmin,
  conditionalApprovalValidation, 
  requestsController.applyConditionalApproval
);

// Advanced Analytics Routes (Manager and Admin only)
router.get('/analytics/advanced', 
  requireManager,
  requestsController.getAdvancedRequestAnalytics
);

router.get('/analytics/bottlenecks', 
  requireManager,
  requestsController.getRequestBottlenecks
);

module.exports = router;
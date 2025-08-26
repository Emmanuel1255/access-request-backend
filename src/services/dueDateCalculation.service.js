// src/services/dueDateCalculation.service.js
const { Request, ApprovalChain, FormTemplate, ApprovalConfig } = require('../models');
const logger = require('../utils/logger');

class DueDateCalculationService {
  constructor() {
    this.businessHours = {
      start: 8, // 8 AM
      end: 17,  // 5 PM
      weekdays: [1, 2, 3, 4, 5] // Monday to Friday
    };

    this.holidays = [
      // Add your organization's holidays here
      '2025-01-01', // New Year's Day
      '2025-04-27', // Independence Day (Sierra Leone)
      '2025-12-25', // Christmas Day
      // Add more holidays as needed
    ];
  }

  /**
   * Calculate due date for a request based on approval workflow
   */
  async calculateRequestDueDate(requestId) {
    try {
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

      // Get approval chain for duration calculation
      const approvalChain = await ApprovalChain.findAll({
        where: { requestId },
        order: [['approvalOrder', 'ASC']]
      });

      const formData = request.getFormData();
      const startDate = request.submittedAt || new Date();

      // Calculate total estimated duration
      let totalHours = 0;
      const approverMode = request.template.approvalConfig?.approverMode || 'sequential';

      if (approverMode === 'sequential') {
        // Sequential: sum all approval times
        totalHours = approvalChain.reduce((sum, approval) => {
          return sum + (approval.estimatedDuration || 24);
        }, 0);
      } else {
        // Parallel: use the longest approval time
        totalHours = Math.max(
          ...approvalChain.map(approval => approval.estimatedDuration || 24),
          0
        );
      }

      // Apply priority adjustments
      totalHours = this.adjustForPriority(totalHours, request.priority);

      // Apply complexity adjustments
      totalHours = this.adjustForComplexity(totalHours, formData, request.template);

      // Calculate business date
      const dueDate = this.addBusinessHours(startDate, totalHours);

      // Add buffer based on request type
      const bufferedDueDate = this.addBuffer(dueDate, formData, request.priority);

      return {
        success: true,
        dueDate: bufferedDueDate,
        calculation: {
          startDate,
          totalEstimatedHours: totalHours,
          businessDaysUsed: this.calculateBusinessDays(startDate, bufferedDueDate),
          adjustments: this.getAdjustmentSummary(request, formData, totalHours),
          breakdown: this.getTimeBreakdown(approvalChain, approverMode)
        }
      };

    } catch (error) {
      logger.error('Due date calculation error:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Adjust duration based on priority
   */
  adjustForPriority(baseHours, priority) {
    const priorityMultipliers = {
      'critical': 0.25,  // 25% of normal time
      'urgent': 0.5,     // 50% of normal time
      'high': 0.75,      // 75% of normal time
      'normal': 1.0,     // Normal time
      'low': 1.5         // 150% of normal time
    };

    const multiplier = priorityMultipliers[priority] || 1.0;
    return Math.round(baseHours * multiplier);
  }

  /**
   * Adjust duration based on request complexity
   */
  adjustForComplexity(baseHours, formData, template) {
    let adjustedHours = baseHours;

    // Financial complexity
    if (formData.totalCost) {
      const cost = parseFloat(formData.totalCost);
      if (cost > 100000) {
        adjustedHours *= 1.5; // High-value requests take longer
      } else if (cost > 10000) {
        adjustedHours *= 1.2;
      }
    }

    // System complexity
    if (formData.systemAccess && Array.isArray(formData.systemAccess)) {
      const systemCount = formData.systemAccess.length;
      if (systemCount > 5) {
        adjustedHours *= 1.3;
      } else if (systemCount > 2) {
        adjustedHours *= 1.1;
      }
    }

    // Access level complexity
    if (formData.accessLevel) {
      const complexLevels = ['administrator', 'super_admin', 'full_control'];
      if (complexLevels.includes(formData.accessLevel)) {
        adjustedHours *= 1.4;
      }
    }

    // Form complexity (number of fields)
    const fieldCount = template.getFieldCount();
    if (fieldCount > 20) {
      adjustedHours *= 1.2;
    } else if (fieldCount > 10) {
      adjustedHours *= 1.1;
    }

    return Math.round(adjustedHours);
  }

  /**
   * Add business hours to a date, excluding weekends and holidays
   */
  addBusinessHours(startDate, hoursToAdd) {
    const result = new Date(startDate);
    let remainingHours = hoursToAdd;

    while (remainingHours > 0) {
      // Skip weekends
      if (!this.isBusinessDay(result)) {
        result.setDate(result.getDate() + 1);
        result.setHours(this.businessHours.start, 0, 0, 0);
        continue;
      }

      // Calculate hours available in current day
      const currentHour = result.getHours();
      const currentMinute = result.getMinutes();
      
      let hoursAvailableToday;
      if (currentHour < this.businessHours.start) {
        // Before business hours
        hoursAvailableToday = this.businessHours.end - this.businessHours.start;
        result.setHours(this.businessHours.start, 0, 0, 0);
      } else if (currentHour >= this.businessHours.end) {
        // After business hours, move to next day
        result.setDate(result.getDate() + 1);
        result.setHours(this.businessHours.start, 0, 0, 0);
        continue;
      } else {
        // During business hours
        const currentTime = currentHour + (currentMinute / 60);
        hoursAvailableToday = this.businessHours.end - currentTime;
      }

      if (remainingHours <= hoursAvailableToday) {
        // Can finish today
        const hoursToAddToday = remainingHours;
        const minutesToAdd = Math.round((hoursToAddToday % 1) * 60);
        const wholeHours = Math.floor(hoursToAddToday);
        
        result.setHours(result.getHours() + wholeHours);
        result.setMinutes(result.getMinutes() + minutesToAdd);
        
        remainingHours = 0;
      } else {
        // Use all available hours today, continue tomorrow
        remainingHours -= hoursAvailableToday;
        result.setDate(result.getDate() + 1);
        result.setHours(this.businessHours.start, 0, 0, 0);
      }
    }

    return result;
  }

  /**
   * Check if a date is a business day
   */
  isBusinessDay(date) {
    const dayOfWeek = date.getDay();
    const dateString = date.toISOString().split('T')[0];
    
    return this.businessHours.weekdays.includes(dayOfWeek) && 
           !this.holidays.includes(dateString);
  }

  /**
   * Calculate number of business days between two dates
   */
  calculateBusinessDays(startDate, endDate) {
    let businessDays = 0;
    const current = new Date(startDate);
    current.setHours(0, 0, 0, 0);
    
    const end = new Date(endDate);
    end.setHours(0, 0, 0, 0);

    while (current <= end) {
      if (this.isBusinessDay(current)) {
        businessDays++;
      }
      current.setDate(current.getDate() + 1);
    }

    return businessDays;
  }

  /**
   * Add buffer time based on request characteristics
   */
  addBuffer(dueDate, formData, priority) {
    let bufferHours = 0;

    // Priority-based buffer
    const priorityBuffers = {
      'critical': 0,     // No buffer for critical
      'urgent': 2,       // 2 hour buffer
      'high': 4,         // 4 hour buffer
      'normal': 8,       // 8 hour buffer (1 business day)
      'low': 16          // 16 hour buffer (2 business days)
    };

    bufferHours += priorityBuffers[priority] || 8;

    // Complexity-based buffer
    if (formData.totalCost && parseFloat(formData.totalCost) > 50000) {
      bufferHours += 8; // Extra day for high-value requests
    }

    if (formData.systemAccess && Array.isArray(formData.systemAccess) && formData.systemAccess.length > 3) {
      bufferHours += 4; // Extra half day for complex access requests
    }

    // Weekend buffer - if due date falls on weekend, extend to Monday
    const bufferedDate = this.addBusinessHours(dueDate, bufferHours);
    
    if (!this.isBusinessDay(bufferedDate)) {
      // Move to next business day
      while (!this.isBusinessDay(bufferedDate)) {
        bufferedDate.setDate(bufferedDate.getDate() + 1);
      }
      bufferedDate.setHours(this.businessHours.end, 0, 0, 0);
    }

    return bufferedDate;
  }

  /**
   * Get summary of all adjustments applied
   */
  getAdjustmentSummary(request, formData, finalHours) {
    const adjustments = [];

    // Priority adjustment
    if (request.priority !== 'normal') {
      const priorityNames = {
        'critical': 'Critical Priority (-75%)',
        'urgent': 'Urgent Priority (-50%)',
        'high': 'High Priority (-25%)',
        'low': 'Low Priority (+50%)'
      };
      adjustments.push(priorityNames[request.priority]);
    }

    // Complexity adjustments
    if (formData.totalCost && parseFloat(formData.totalCost) > 10000) {
      adjustments.push(`High Value Request (+${parseFloat(formData.totalCost) > 100000 ? '50' : '20'}%)`);
    }

    if (formData.systemAccess && Array.isArray(formData.systemAccess) && formData.systemAccess.length > 2) {
      adjustments.push(`Multiple Systems (+${formData.systemAccess.length > 5 ? '30' : '10'}%)`);
    }

    if (formData.accessLevel && ['administrator', 'super_admin'].includes(formData.accessLevel)) {
      adjustments.push('Privileged Access (+40%)');
    }

    return adjustments;
  }

  /**
   * Get breakdown of time allocation
   */
  getTimeBreakdown(approvalChain, mode) {
    const breakdown = [];

    if (mode === 'sequential') {
      approvalChain.forEach((approval, index) => {
        breakdown.push({
          step: index + 1,
          approver: approval.approverName,
          role: approval.approverRole,
          estimatedHours: approval.estimatedDuration || 24,
          type: 'approval'
        });
      });
    } else {
      breakdown.push({
        step: 1,
        approvers: approvalChain.map(a => a.approverName).join(', '),
        estimatedHours: Math.max(...approvalChain.map(a => a.estimatedDuration || 24)),
        type: 'parallel_approval'
      });
    }

    return breakdown;
  }

  /**
   * Calculate SLA compliance metrics
   */
  async calculateSLAMetrics(requestId) {
    try {
      const request = await Request.findByPk(requestId);
      if (!request) {
        return { success: false, error: 'Request not found' };
      }

      const now = new Date();
      const metrics = {};

      // Overall SLA
      if (request.dueDate) {
        const totalTime = request.dueDate - (request.submittedAt || request.createdAt);
        const elapsedTime = now - (request.submittedAt || request.createdAt);
        
        metrics.overall = {
          dueDate: request.dueDate,
          totalAllowedTime: totalTime,
          elapsedTime,
          remainingTime: Math.max(0, request.dueDate - now),
          percentageUsed: Math.min(100, (elapsedTime / totalTime) * 100),
          status: now > request.dueDate ? 'overdue' : 'on_track',
          overdueDuration: now > request.dueDate ? now - request.dueDate : 0
        };
      }

      // Individual approval SLAs
      const approvals = await ApprovalChain.findAll({
        where: { requestId },
        order: [['approvalOrder', 'ASC']]
      });

      metrics.approvals = approvals.map(approval => {
        const approvalMetrics = {
          approver: approval.approverName,
          role: approval.approverRole,
          estimatedDuration: approval.estimatedDuration,
          status: approval.status
        };

        if (approval.status === 'pending') {
          const elapsed = now - approval.createdAt;
          const estimated = (approval.estimatedDuration || 24) * 60 * 60 * 1000; // Convert to ms
          
          approvalMetrics.elapsedTime = elapsed;
          approvalMetrics.estimatedTime = estimated;
          approvalMetrics.percentageUsed = Math.min(100, (elapsed / estimated) * 100);
          approvalMetrics.isOverdue = elapsed > estimated;
          approvalMetrics.overdueDuration = elapsed > estimated ? elapsed - estimated : 0;
        } else if (approval.actionDate) {
          const actualDuration = approval.actionDate - approval.createdAt;
          const estimated = (approval.estimatedDuration || 24) * 60 * 60 * 1000;
          
          approvalMetrics.actualDuration = actualDuration;
          approvalMetrics.estimatedTime = estimated;
          approvalMetrics.variance = actualDuration - estimated;
          approvalMetrics.wasOnTime = actualDuration <= estimated;
        }

        return approvalMetrics;
      });

      return { success: true, metrics };

    } catch (error) {
      logger.error('SLA metrics calculation error:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get upcoming due dates for dashboard
   */
  async getUpcomingDueDates(filters = {}) {
    try {
      const whereClause = {
        status: ['pending', 'in_review'],
        dueDate: { [Op.not]: null }
      };

      // Apply filters
      if (filters.assignedTo) {
        whereClause.assignedTo = filters.assignedTo;
      }

      if (filters.priority) {
        whereClause.priority = filters.priority;
      }

      const requests = await Request.findAll({
        where: whereClause,
        include: [
          {
            model: FormTemplate,
            as: 'template',
            attributes: ['templateName', 'category']
          },
          {
            model: User,
            as: 'requester',
            attributes: ['username', 'email']
          },
          {
            model: User,
            as: 'assignedUser',
            attributes: ['username', 'email']
          }
        ],
        order: [['dueDate', 'ASC']]
      });

      const now = new Date();
      const categorized = {
        overdue: [],
        dueToday: [],
        dueTomorrow: [],
        dueThisWeek: [],
        dueNextWeek: [],
        dueLater: []
      };

      requests.forEach(request => {
        const dueDate = new Date(request.dueDate);
        const daysDiff = Math.ceil((dueDate - now) / (1000 * 60 * 60 * 24));

        const requestData = {
          ...request.toJSON(),
          daysDiff,
          isOverdue: daysDiff < 0,
          urgencyLevel: this.calculateUrgencyLevel(daysDiff, request.priority)
        };

        if (daysDiff < 0) {
          categorized.overdue.push(requestData);
        } else if (daysDiff === 0) {
          categorized.dueToday.push(requestData);
        } else if (daysDiff === 1) {
          categorized.dueTomorrow.push(requestData);
        } else if (daysDiff <= 7) {
          categorized.dueThisWeek.push(requestData);
        } else if (daysDiff <= 14) {
          categorized.dueNextWeek.push(requestData);
        } else {
          categorized.dueLater.push(requestData);
        }
      });

      return {
        success: true,
        dueDates: categorized,
        summary: {
          total: requests.length,
          overdue: categorized.overdue.length,
          dueToday: categorized.dueToday.length,
          dueTomorrow: categorized.dueTomorrow.length,
          dueThisWeek: categorized.dueThisWeek.length
        }
      };

    } catch (error) {
      logger.error('Upcoming due dates error:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Calculate urgency level based on days until due and priority
   */
  calculateUrgencyLevel(daysDiff, priority) {
    if (daysDiff < 0) return 'critical'; // Overdue
    
    const priorityWeights = {
      'critical': 4,
      'urgent': 3,
      'high': 2,
      'normal': 1,
      'low': 0.5
    };

    const weight = priorityWeights[priority] || 1;
    const urgencyScore = weight * (1 / Math.max(1, daysDiff));

    if (urgencyScore >= 4) return 'critical';
    if (urgencyScore >= 2) return 'high';
    if (urgencyScore >= 1) return 'medium';
    return 'low';
  }

  /**
   * Update due dates for existing requests
   */
  async recalculateRequestDueDate(requestId) {
    try {
      const result = await this.calculateRequestDueDate(requestId);
      
      if (result.success) {
        await Request.update(
          { 
            dueDate: result.dueDate,
            estimatedApprovalTime: result.calculation.totalEstimatedHours
          },
          { where: { id: requestId } }
        );

        logger.info(`Due date recalculated for request ${requestId}`);
        return { success: true, newDueDate: result.dueDate };
      }

      return result;

    } catch (error) {
      logger.error('Due date recalculation error:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Bulk recalculate due dates
   */
  async bulkRecalculateDueDates(filters = {}) {
    try {
      const whereClause = {
        status: ['pending', 'in_review']
      };

      if (filters.templateId) whereClause.templateId = filters.templateId;
      if (filters.priority) whereClause.priority = filters.priority;

      const requests = await Request.findAll({
        where: whereClause,
        attributes: ['id']
      });

      const results = {
        total: requests.length,
        successful: 0,
        failed: 0,
        errors: []
      };

      for (const request of requests) {
        try {
          const result = await this.recalculateRequestDueDate(request.id);
          if (result.success) {
            results.successful++;
          } else {
            results.failed++;
            results.errors.push({
              requestId: request.id,
              error: result.error
            });
          }
        } catch (error) {
          results.failed++;
          results.errors.push({
            requestId: request.id,
            error: error.message
          });
        }
      }

      logger.info(`Bulk due date recalculation completed: ${results.successful}/${results.total} successful`);
      return { success: true, results };

    } catch (error) {
      logger.error('Bulk due date recalculation error:', error);
      return { success: false, error: error.message };
    }
  }
}

module.exports = new DueDateCalculationService();
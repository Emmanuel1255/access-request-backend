// src/services/conditionalApproval.service.js
const { Request, ApprovalChain, FormTemplate, User, ApprovalConfig } = require('../models');
const logger = require('../utils/logger');

class ConditionalApprovalService {
  /**
   * Evaluate conditional approval rules based on form data
   */
  async evaluateApprovalConditions(requestId) {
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

      const formData = request.getFormData();
      const approvalConfig = request.template.approvalConfig;

      if (!approvalConfig) {
        return { success: true, modifications: [], reason: 'No approval configuration' };
      }

      // Apply conditional approval logic
      const modifications = [];
      const approvers = approvalConfig.getApprovers();

      // Rule 1: Auto-approve low-risk requests
      const autoApprovalResult = this.checkAutoApprovalEligibility(formData, request);
      if (autoApprovalResult.eligible) {
        modifications.push({
          type: 'auto_approve',
          reason: autoApprovalResult.reason,
          data: autoApprovalResult
        });
        return { success: true, modifications };
      }

      // Rule 2: Skip approvers based on conditions
      const skipConditions = this.evaluateSkipConditions(formData, approvers);
      modifications.push(...skipConditions);

      // Rule 3: Add additional approvers for high-risk requests
      const additionalApprovers = await this.evaluateAdditionalApprovers(formData, request);
      modifications.push(...additionalApprovers);

      // Rule 4: Modify approval order based on urgency
      const orderModifications = this.evaluateOrderModifications(formData, request.priority);
      modifications.push(...orderModifications);

      // Rule 5: Set approval timeouts based on complexity
      const timeoutModifications = this.evaluateTimeoutModifications(formData, request.priority);
      modifications.push(...timeoutModifications);

      return {
        success: true,
        modifications,
        totalModifications: modifications.length
      };

    } catch (error) {
      logger.error('Error evaluating approval conditions:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Check if request is eligible for auto-approval
   */
  checkAutoApprovalEligibility(formData, request) {
    const autoApprovalRules = [
      {
        name: 'low_value_purchase',
        condition: formData.totalCost && formData.totalCost < 1000,
        reason: 'Purchase amount under $1,000 threshold'
      },
      {
        name: 'standard_access_renewal',
        condition: formData.accessType === 'modify' && 
                  formData.accessLevel === 'read_only' &&
                  request.priority === 'low',
        reason: 'Standard read-only access modification'
      },
      {
        name: 'temporary_low_risk',
        condition: formData.duration === 'one_time' &&
                  formData.accessLevel === 'read_only' &&
                  request.priority !== 'critical',
        reason: 'One-time read-only access request'
      },
      {
        name: 'pre_approved_system',
        condition: formData.systemAccess && 
                  Array.isArray(formData.systemAccess) &&
                  formData.systemAccess.length === 1 &&
                  ['monitoring_tools', 'documentation'].includes(formData.systemAccess[0]),
        reason: 'Access to pre-approved low-risk systems'
      }
    ];

    for (const rule of autoApprovalRules) {
      if (rule.condition) {
        return {
          eligible: true,
          rule: rule.name,
          reason: rule.reason
        };
      }
    }

    return { eligible: false };
  }

  /**
   * Evaluate conditions for skipping approvers
   */
  evaluateSkipConditions(formData, approvers) {
    const modifications = [];

    // Skip department manager for cross-department requests
    if (formData.department && formData.requestingDepartment !== formData.targetDepartment) {
      const departmentManager = approvers.find(a => a.role === 'manager' && a.department === formData.requestingDepartment);
      if (departmentManager) {
        modifications.push({
          type: 'skip_approver',
          approverId: departmentManager.userId,
          reason: 'Cross-department request - department manager approval not required'
        });
      }
    }

    // Skip finance approval for non-financial requests
    if (!formData.totalCost && !formData.budgetCode) {
      const financeApprover = approvers.find(a => a.department === 'finance');
      if (financeApprover) {
        modifications.push({
          type: 'skip_approver',
          approverId: financeApprover.userId,
          reason: 'No financial component - finance approval not required'
        });
      }
    }

    return modifications;
  }

  /**
   * Evaluate need for additional approvers
   */
  async evaluateAdditionalApprovers(formData, request) {
    const modifications = [];

    try {
      // Add security approval for privileged access
      if (formData.accessLevel && ['administrator', 'super_admin'].includes(formData.accessLevel)) {
        const securityApprover = await User.findOne({
          where: { role: 'admin', isActive: true },
          order: [['createdAt', 'ASC']]
        });

        if (securityApprover) {
          modifications.push({
            type: 'add_approver',
            approverId: securityApprover.id,
            approverName: securityApprover.username,
            approverRole: 'security_admin',
            order: 999, // Add at end
            reason: 'Privileged access requires additional security approval'
          });
        }
      }

      // Add compliance approval for sensitive systems
      if (formData.systemAccess && Array.isArray(formData.systemAccess)) {
        const sensitiveeSystems = ['billing_system', 'customer_management', 'financial_reporting'];
        const hasSensitiveAccess = formData.systemAccess.some(system => sensitiveeSystems.includes(system));

        if (hasSensitiveAccess) {
          const complianceApprover = await User.findOne({
            where: { role: 'manager', isActive: true },
            order: [['createdAt', 'DESC']] // Get newest manager as compliance officer
          });

          if (complianceApprover) {
            modifications.push({
              type: 'add_approver',
              approverId: complianceApprover.id,
              approverName: complianceApprover.username,
              approverRole: 'compliance_officer',
              order: 998,
              reason: 'Sensitive system access requires compliance approval'
            });
          }
        }
      }

      // Add executive approval for high-value requests
      if (formData.totalCost && formData.totalCost > 50000) {
        const executiveApprover = await User.findOne({
          where: { role: 'admin', isActive: true },
          order: [['id', 'ASC']] // Get primary admin as executive
        });

        if (executiveApprover) {
          modifications.push({
            type: 'add_approver',
            approverId: executiveApprover.id,
            approverName: executiveApprover.username,
            approverRole: 'executive',
            order: 1000,
            reason: `High-value request (${formData.totalCost}) requires executive approval`
          });
        }
      }

    } catch (error) {
      logger.error('Error evaluating additional approvers:', error);
    }

    return modifications;
  }

  /**
   * Evaluate approval order modifications
   */
  evaluateOrderModifications(formData, priority) {
    const modifications = [];

    // Expedite critical/urgent requests
    if (['critical', 'urgent'].includes(priority)) {
      modifications.push({
        type: 'reorder_approvals',
        newOrder: 'priority_first',
        reason: `${priority.toUpperCase()} priority requires expedited approval`
      });
    }

    // Parallel processing for independent approvals
    if (formData.accessType === 'modify' && formData.accessLevel === 'read_only') {
      modifications.push({
        type: 'enable_parallel',
        reason: 'Low-risk modification can be processed in parallel'
      });
    }

    return modifications;
  }

  /**
   * Evaluate timeout modifications
   */
  evaluateTimeoutModifications(formData, priority) {
    const modifications = [];

    // Shorter timeouts for urgent requests
    const timeoutRules = {
      'critical': 1, // 1 hour
      'urgent': 2,   // 2 hours
      'high': 4,     // 4 hours
      'normal': 24,  // 24 hours
      'low': 48      // 48 hours
    };

    const baseTimeout = timeoutRules[priority] || 24;
    let adjustedTimeout = baseTimeout;

    // Reduce timeout for simple requests
    if (formData.accessType === 'temporary' && formData.duration === 'one_time') {
      adjustedTimeout = Math.max(1, baseTimeout * 0.5);
      modifications.push({
        type: 'adjust_timeout',
        originalTimeout: baseTimeout,
        newTimeout: adjustedTimeout,
        reason: 'Temporary one-time access - reduced timeout'
      });
    }

    // Increase timeout for complex requests
    if (formData.systemAccess && Array.isArray(formData.systemAccess) && formData.systemAccess.length > 5) {
      adjustedTimeout = baseTimeout * 1.5;
      modifications.push({
        type: 'adjust_timeout',
        originalTimeout: baseTimeout,
        newTimeout: adjustedTimeout,
        reason: 'Complex multi-system access - extended timeout'
      });
    }

    return modifications;
  }

  /**
   * Apply conditional approval modifications to request
   */
  async applyApprovalModifications(requestId, modifications) {
    try {
      const results = [];

      for (const modification of modifications) {
        const result = await this.applyModification(requestId, modification);
        results.push({
          modification: modification.type,
          success: result.success,
          details: result
        });
      }

      return {
        success: true,
        applied: results.filter(r => r.success).length,
        failed: results.filter(r => !r.success).length,
        results
      };

    } catch (error) {
      logger.error('Error applying approval modifications:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Apply individual modification
   */
  async applyModification(requestId, modification) {
    try {
      switch (modification.type) {
        case 'auto_approve':
          return await this.applyAutoApproval(requestId, modification);
        
        case 'skip_approver':
          return await this.applySkipApprover(requestId, modification);
        
        case 'add_approver':
          return await this.applyAddApprover(requestId, modification);
        
        case 'adjust_timeout':
          return await this.applyTimeoutAdjustment(requestId, modification);
        
        case 'enable_parallel':
          return await this.applyParallelProcessing(requestId, modification);
        
        default:
          return { success: false, error: `Unknown modification type: ${modification.type}` };
      }
    } catch (error) {
      logger.error(`Error applying modification ${modification.type}:`, error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Apply auto-approval
   */
  async applyAutoApproval(requestId, modification) {
    const request = await Request.findByPk(requestId);
    
    await request.update({
      status: 'approved',
      completedAt: new Date(),
      currentApprovalLevel: request.totalApprovalLevels || 1,
      actualApprovalTime: 0
    });

    // Mark all pending approvals as auto-approved
    await ApprovalChain.update(
      { 
        status: 'auto_approved',
        actionDate: new Date(),
        comments: `Auto-approved: ${modification.reason}`
      },
      { where: { requestId, status: 'pending' } }
    );

    const RequestManagementService = require('./requestManagement.service');
    await RequestManagementService.addComment(
      requestId,
      null,
      `Request auto-approved: ${modification.reason}`,
      'system',
      false
    );

    return { success: true, reason: modification.reason };
  }

  /**
   * Apply skip approver
   */
  async applySkipApprover(requestId, modification) {
    await ApprovalChain.update(
      { 
        status: 'skipped',
        actionDate: new Date(),
        comments: modification.reason
      },
      { 
        where: { 
          requestId, 
          approverId: modification.approverId,
          status: 'pending'
        } 
      }
    );

    return { success: true, approverId: modification.approverId };
  }

  /**
   * Apply add approver
   */
  async applyAddApprover(requestId, modification) {
    const newApproval = await ApprovalChain.create({
      requestId,
      approverId: modification.approverId,
      approvalOrder: modification.order,
      approverName: modification.approverName,
      approverRole: modification.approverRole,
      approverEmail: modification.approverEmail || '',
      status: 'pending',
      estimatedDuration: 4,
      metadata: JSON.stringify({
        addedByConditionalLogic: true,
        reason: modification.reason
      })
    });

    return { success: true, approvalId: newApproval.id };
  }

  /**
   * Apply timeout adjustment
   */
  async applyTimeoutAdjustment(requestId, modification) {
    await ApprovalChain.update(
      { estimatedDuration: modification.newTimeout },
      { where: { requestId, status: 'pending' } }
    );

    return { 
      success: true, 
      newTimeout: modification.newTimeout,
      originalTimeout: modification.originalTimeout
    };
  }

  /**
   * Apply parallel processing
   */
  async applyParallelProcessing(requestId, modification) {
    await ApprovalChain.update(
      { isParallel: true },
      { where: { requestId, status: 'pending' } }
    );

    return { success: true };
  }
}

module.exports = new ConditionalApprovalService();
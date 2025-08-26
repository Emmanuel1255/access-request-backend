// src/services/workflowSimulation.service.js
const { FormTemplate, ApprovalConfig, User } = require('../models');
const logger = require('../utils/logger');

class WorkflowSimulationService {
  /**
   * Simulate approval workflow for a template and form data
   */
  async simulateWorkflow(templateId, formData = {}) {
    try {
      const template = await FormTemplate.findByPk(templateId, {
        include: [{ model: ApprovalConfig, as: 'approvalConfig' }]
      });

      if (!template) {
        return { 
          success: false, 
          error: 'Template not found' 
        };
      }

      if (!template.approvalConfig) {
        return {
          success: true,
          simulation: {
            totalLevels: 0,
            estimatedDuration: 0,
            approvers: [],
            autoApproved: true,
            reason: 'No approval configuration'
          }
        };
      }

      const approvers = template.approvalConfig.getApprovers();
      const approverMode = template.approvalConfig.approverMode;

      // Get actual user details for simulation
      const approverDetails = await this.getApproverDetails(approvers);
      
      // Calculate estimated durations based on various factors
      const simulation = await this.calculateWorkflowMetrics(
        approverDetails, 
        approverMode, 
        formData,
        template
      );

      return {
        success: true,
        simulation: {
          totalLevels: approverDetails.length,
          estimatedDuration: simulation.totalDuration,
          averageDuration: simulation.averageDuration,
          approvers: simulation.approvers,
          approverMode,
          criticalPath: simulation.criticalPath,
          risks: simulation.risks,
          recommendations: simulation.recommendations
        }
      };

    } catch (error) {
      logger.error('Workflow simulation error:', error);
      return { 
        success: false, 
        error: error.message 
      };
    }
  }

  /**
   * Get detailed information about approvers
   */
  async getApproverDetails(approvers) {
    const details = [];

    for (const approver of approvers) {
      try {
        const user = await User.findByPk(approver.userId);
        if (user && user.isActive) {
          details.push({
            ...approver,
            user: {
              id: user.id,
              username: user.username,
              email: user.email,
              role: user.role,
              department: user.department,
              isActive: user.isActive,
              lastLogin: user.lastLogin
            },
            availability: await this.assessApproverAvailability(user),
            workload: await this.assessApproverWorkload(user.id),
            averageResponseTime: await this.getAverageResponseTime(user.id)
          });
        } else {
          logger.warn(`Approver ${approver.userId} not found or inactive`);
        }
      } catch (error) {
        logger.error(`Error getting details for approver ${approver.userId}:`, error);
      }
    }

    return details;
  }

  /**
   * Calculate workflow metrics and estimates
   */
  async calculateWorkflowMetrics(approvers, mode, formData, template) {
    const metrics = {
      approvers: [],
      totalDuration: 0,
      averageDuration: 0,
      criticalPath: [],
      risks: [],
      recommendations: []
    };

    let maxDuration = 0;
    let totalSequentialDuration = 0;

    for (const [index, approver] of approvers.entries()) {
      // Calculate base duration for this approver
      const baseDuration = this.calculateBaseDuration(approver.user.role);
      
      // Apply complexity factors
      const complexityFactor = this.calculateComplexityFactor(formData, template);
      
      // Apply workload factor
      const workloadFactor = this.calculateWorkloadFactor(approver.workload);
      
      // Apply availability factor
      const availabilityFactor = this.calculateAvailabilityFactor(approver.availability);
      
      // Apply historical factor
      const historicalFactor = this.calculateHistoricalFactor(approver.averageResponseTime);

      const estimatedDuration = Math.round(
        baseDuration * complexityFactor * workloadFactor * availabilityFactor * historicalFactor
      );

      const approverMetrics = {
        ...approver,
        estimatedDuration,
        baseDuration,
        factors: {
          complexity: complexityFactor,
          workload: workloadFactor,
          availability: availabilityFactor,
          historical: historicalFactor
        },
        risks: this.identifyApproverRisks(approver, estimatedDuration),
        order: index + 1
      };

      metrics.approvers.push(approverMetrics);

      // Calculate critical path based on mode
      if (mode === 'sequential') {
        totalSequentialDuration += estimatedDuration;
        metrics.criticalPath.push({
          approverId: approver.user.id,
          approverName: approver.user.username,
          duration: estimatedDuration,
          cumulativeDuration: totalSequentialDuration
        });
      } else {
        maxDuration = Math.max(maxDuration, estimatedDuration);
      }
    }

    // Set total duration based on mode
    metrics.totalDuration = mode === 'sequential' ? totalSequentialDuration : maxDuration;
    metrics.averageDuration = approvers.length > 0 ? 
      Math.round(metrics.approvers.reduce((sum, a) => sum + a.estimatedDuration, 0) / approvers.length) : 0;

    // Identify workflow-level risks
    metrics.risks = this.identifyWorkflowRisks(metrics, mode, formData);

    // Generate recommendations
    metrics.recommendations = this.generateRecommendations(metrics, mode, formData);

    return metrics;
  }

  /**
   * Calculate base duration by role
   */
  calculateBaseDuration(role) {
    const baseDurations = {
      'admin': 2,      // 2 hours
      'manager': 4,    // 4 hours  
      'approver': 8,   // 8 hours
      'user': 24       // 24 hours
    };

    return baseDurations[role] || 24;
  }

  /**
   * Calculate complexity factor based on form data
   */
  calculateComplexityFactor(formData, template) {
    let factor = 1.0;

    // Check for high-value requests
    if (formData.totalCost) {
      if (formData.totalCost > 50000) factor += 0.5;
      else if (formData.totalCost > 10000) factor += 0.3;
      else if (formData.totalCost > 1000) factor += 0.1;
    }

    // Check for multiple systems
    if (formData.systemAccess && Array.isArray(formData.systemAccess)) {
      if (formData.systemAccess.length > 5) factor += 0.4;
      else if (formData.systemAccess.length > 3) factor += 0.2;
    }

    // Check for privileged access
    if (formData.accessLevel && ['administrator', 'super_admin'].includes(formData.accessLevel)) {
      factor += 0.3;
    }

    // Check for sensitive systems
    const sensitiveSystems = ['billing_system', 'customer_management', 'financial_reporting'];
    if (formData.systemAccess && Array.isArray(formData.systemAccess)) {
      const hasSensitive = formData.systemAccess.some(system => sensitiveSystems.includes(system));
      if (hasSensitive) factor += 0.2;
    }

    // Template complexity (number of fields)
    const schema = template.getFormSchema();
    const fieldCount = template.getFieldCount();
    if (fieldCount > 20) factor += 0.2;
    else if (fieldCount > 10) factor += 0.1;

    return Math.min(factor, 3.0); // Cap at 3x
  }

  /**
   * Calculate workload factor
   */
  calculateWorkloadFactor(workload) {
    if (!workload) return 1.0;

    if (workload.pendingApprovals > 10) return 1.5;
    if (workload.pendingApprovals > 5) return 1.3;
    if (workload.pendingApprovals > 2) return 1.1;
    
    return 1.0;
  }

  /**
   * Calculate availability factor
   */
  calculateAvailabilityFactor(availability) {
    if (!availability) return 1.0;

    if (availability.status === 'out_of_office') return 3.0;
    if (availability.status === 'busy') return 1.5;
    if (availability.status === 'away') return 1.2;
    
    return 1.0;
  }

  /**
   * Calculate historical factor based on average response time
   */
  calculateHistoricalFactor(averageResponseTime) {
    if (!averageResponseTime) return 1.0;

    // Compare to role-based expected times
    if (averageResponseTime > 48) return 1.4; // Slow responder
    if (averageResponseTime > 24) return 1.2;
    if (averageResponseTime < 2) return 0.8;  // Fast responder
    
    return 1.0;
  }

  /**
   * Assess approver availability (placeholder)
   */
  async assessApproverAvailability(user) {
    // Placeholder - in real implementation, this would check:
    // - Calendar integration
    // - Out of office status
    // - Recent activity
    // - Time zone considerations
    
    const now = new Date();
    const lastLogin = user.lastLogin ? new Date(user.lastLogin) : null;
    
    if (!lastLogin) {
      return { status: 'unknown', lastSeen: null, score: 0.5 };
    }

    const hoursSinceLogin = (now - lastLogin) / (1000 * 60 * 60);
    
    if (hoursSinceLogin > 168) { // More than a week
      return { status: 'away', lastSeen: lastLogin, score: 0.3 };
    } else if (hoursSinceLogin > 24) {
      return { status: 'busy', lastSeen: lastLogin, score: 0.7 };
    } else {
      return { status: 'available', lastSeen: lastLogin, score: 1.0 };
    }
  }

  /**
   * Assess approver current workload (placeholder)
   */
  async assessApproverWorkload(userId) {
    // Placeholder - in real implementation, this would query:
    // - Current pending approvals
    // - Recent approval volume
    // - Time to complete recent approvals
    
    try {
      const { ApprovalChain } = require('../models');
      
      const pendingCount = await ApprovalChain.count({
        where: {
          approverId: userId,
          status: 'pending'
        }
      });

      return {
        pendingApprovals: pendingCount,
        score: pendingCount === 0 ? 1.0 : Math.max(0.2, 1.0 - (pendingCount * 0.1))
      };
    } catch (error) {
      return { pendingApprovals: 0, score: 1.0 };
    }
  }

  /**
   * Get average response time for approver (placeholder)
   */
  async getAverageResponseTime(userId) {
    // Placeholder - in real implementation, this would calculate:
    // - Average time from assignment to approval
    // - Trends over time
    // - Comparison to peer averages
    
    try {
      const { ApprovalChain } = require('../models');
      
      const recentApprovals = await ApprovalChain.findAll({
        where: {
          approverId: userId,
          status: ['approved', 'rejected'],
          actualDuration: { [require('sequelize').Op.not]: null }
        },
        limit: 10,
        order: [['actionDate', 'DESC']]
      });

      if (recentApprovals.length === 0) return null;

      const totalHours = recentApprovals.reduce((sum, approval) => sum + approval.actualDuration, 0);
      return totalHours / recentApprovals.length;
    } catch (error) {
      return null;
    }
  }

  /**
   * Identify risks for individual approver
   */
  identifyApproverRisks(approver, estimatedDuration) {
    const risks = [];

    if (estimatedDuration > 48) {
      risks.push({
        type: 'delay_risk',
        severity: 'high',
        description: 'Estimated duration exceeds 48 hours'
      });
    }

    if (approver.availability?.status === 'out_of_office') {
      risks.push({
        type: 'availability_risk',
        severity: 'critical',
        description: 'Approver appears to be out of office'
      });
    }

    if (approver.workload?.pendingApprovals > 5) {
      risks.push({
        type: 'workload_risk',
        severity: 'medium',
        description: 'High number of pending approvals'
      });
    }

    if (!approver.user.lastLogin || 
        (new Date() - new Date(approver.user.lastLogin)) > 7 * 24 * 60 * 60 * 1000) {
      risks.push({
        type: 'inactivity_risk',
        severity: 'high',
        description: 'Approver has not logged in recently'
      });
    }

    return risks;
  }

  /**
   * Identify workflow-level risks
   */
  identifyWorkflowRisks(metrics, mode, formData) {
    const risks = [];

    // Long approval chains
    if (metrics.totalDuration > 120) { // 5 days
      risks.push({
        type: 'duration_risk',
        severity: 'high',
        description: 'Total workflow duration exceeds 5 days',
        impact: 'Delayed request fulfillment'
      });
    }

    // Single point of failure in sequential mode
    if (mode === 'sequential') {
      const criticalApprovers = metrics.approvers.filter(a => a.estimatedDuration > 24);
      if (criticalApprovers.length > 0) {
        risks.push({
          type: 'bottleneck_risk',
          severity: 'medium',
          description: 'Sequential approval chain has potential bottlenecks',
          details: criticalApprovers.map(a => a.user.username)
        });
      }
    }

    // Holiday/weekend risks
    const now = new Date();
    const dayOfWeek = now.getDay();
    if (dayOfWeek === 5 || dayOfWeek === 6) { // Friday or Saturday
      risks.push({
        type: 'timing_risk',
        severity: 'low',
        description: 'Request submitted near weekend - may experience delays'
      });
    }

    // Approver unavailability
    const unavailableApprovers = metrics.approvers.filter(
      a => a.availability?.status === 'out_of_office'
    );
    if (unavailableApprovers.length > 0) {
      risks.push({
        type: 'approver_unavailability',
        severity: 'critical',
        description: 'One or more approvers are currently unavailable',
        details: unavailableApprovers.map(a => a.user.username)
      });
    }

    return risks;
  }

  /**
   * Generate workflow recommendations
   */
  generateRecommendations(metrics, mode, formData) {
    const recommendations = [];

    // Recommend parallel processing for independent approvals
    if (mode === 'sequential' && metrics.totalDuration > 48) {
      const independentApprovals = metrics.approvers.filter(a => 
        !a.risks.some(r => r.type === 'dependency_risk')
      );
      
      if (independentApprovals.length > 1) {
        recommendations.push({
          type: 'process_optimization',
          priority: 'medium',
          description: 'Consider parallel approval for independent approvers',
          potentialSavings: `${Math.round(metrics.totalDuration * 0.3)} hours`
        });
      }
    }

    // Recommend delegation for overloaded approvers
    const overloadedApprovers = metrics.approvers.filter(a => 
      a.workload?.pendingApprovals > 5
    );
    if (overloadedApprovers.length > 0) {
      recommendations.push({
        type: 'delegation',
        priority: 'high',
        description: 'Consider delegating approval to reduce bottlenecks',
        affectedApprovers: overloadedApprovers.map(a => a.user.username)
      });
    }

    // Recommend escalation policies
    if (metrics.totalDuration > 72) {
      recommendations.push({
        type: 'escalation_policy',
        priority: 'medium',
        description: 'Implement automatic escalation after 72 hours',
        reason: 'Long approval chains increase risk of delays'
      });
    }

    // Recommend approval order optimization
    const fastApprovers = metrics.approvers.filter(a => a.estimatedDuration < 4);
    const slowApprovers = metrics.approvers.filter(a => a.estimatedDuration > 24);
    
    if (fastApprovers.length > 0 && slowApprovers.length > 0 && mode === 'sequential') {
      recommendations.push({
        type: 'reorder_approvals',
        priority: 'low',
        description: 'Place fast approvers first to build momentum',
        details: 'Front-load quick approvals to identify issues early'
      });
    }

    return recommendations;
  }

  /**
   * Get workflow templates for common scenarios
   */
  async getWorkflowTemplates() {
    return {
      simple_approval: {
        name: 'Simple Approval',
        description: 'Single approver workflow',
        estimatedDuration: '2-4 hours',
        suitableFor: ['low-value', 'routine', 'read-only access']
      },
      standard_approval: {
        name: 'Standard Approval',
        description: 'Manager + Admin approval',
        estimatedDuration: '4-12 hours',
        suitableFor: ['standard access', 'system modifications', 'temporary access']
      },
      complex_approval: {
        name: 'Complex Approval',
        description: 'Multi-level with security review',
        estimatedDuration: '1-3 days',
        suitableFor: ['privileged access', 'sensitive systems', 'high-value requests']
      },
      emergency_approval: {
        name: 'Emergency Approval',
        description: 'Expedited approval process',
        estimatedDuration: '1-2 hours',
        suitableFor: ['critical issues', 'emergency access', 'production fixes']
      }
    };
  }
}

module.exports = new WorkflowSimulationService();
// src/services/requestTimeline.service.js
const { Request, ApprovalChain, RequestComment, RequestAttachment, User, FormTemplate } = require('../models');
const { Op } = require('sequelize');
const logger = require('../utils/logger');

class RequestTimelineService {
  /**
   * Generate comprehensive timeline for a request
   */
  async generateTimeline(requestId, options = {}) {
    try {
      const { includeSystemEvents = true, includeInternalComments = false, userRole = 'user' } = options;

      // Get request details
      const request = await Request.findByPk(requestId, {
        include: [
          {
            model: FormTemplate,
            as: 'template',
            attributes: ['templateName', 'category']
          },
          {
            model: User,
            as: 'requester',
            attributes: ['username', 'email', 'role']
          }
        ]
      });

      if (!request) {
        return { success: false, error: 'Request not found' };
      }

      // Collect all timeline events
      const events = [];

      // Add request lifecycle events
      await this.addRequestLifecycleEvents(events, request);

      // Add approval events
      await this.addApprovalEvents(events, requestId);

      // Add comment events
      await this.addCommentEvents(events, requestId, includeInternalComments, userRole);

      // Add attachment events
      await this.addAttachmentEvents(events, requestId);

      // Add system events if requested
      if (includeSystemEvents) {
        await this.addSystemEvents(events, request);
      }

      // Sort events by timestamp
      events.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

      // Add duration calculations
      this.addDurationCalculations(events);

      // Generate timeline statistics
      const statistics = this.generateTimelineStatistics(events, request);

      return {
        success: true,
        timeline: {
          requestId,
          requestNumber: request.requestNumber,
          title: request.title,
          status: request.status,
          events,
          statistics,
          generated: new Date().toISOString()
        }
      };

    } catch (error) {
      logger.error('Timeline generation error:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Add request lifecycle events to timeline
   */
  async addRequestLifecycleEvents(events, request) {
    // Request created
    events.push({
      id: `request-created-${request.id}`,
      type: 'request_created',
      category: 'lifecycle',
      timestamp: request.createdAt,
      title: 'Request Created',
      description: `Request ${request.requestNumber} created`,
      actor: {
        type: 'user',
        name: 'Requester',
        id: request.requesterId
      },
      data: {
        requestNumber: request.requestNumber,
        title: request.title,
        priority: request.priority,
        template: request.template?.templateName
      },
      icon: 'plus-circle',
      color: 'blue'
    });

    // Request submitted
    if (request.submittedAt) {
      events.push({
        id: `request-submitted-${request.id}`,
        type: 'request_submitted',
        category: 'lifecycle',
        timestamp: request.submittedAt,
        title: 'Request Submitted',
        description: 'Request submitted for approval',
        actor: {
          type: 'user',
          name: 'Requester',
          id: request.requesterId
        },
        data: {
          totalApprovalLevels: request.totalApprovalLevels,
          estimatedApprovalTime: request.estimatedApprovalTime
        },
        icon: 'send',
        color: 'green'
      });
    }

    // Request completed
    if (request.completedAt) {
      const finalStatus = request.status;
      events.push({
        id: `request-completed-${request.id}`,
        type: 'request_completed',
        category: 'lifecycle',
        timestamp: request.completedAt,
        title: `Request ${finalStatus.charAt(0).toUpperCase() + finalStatus.slice(1)}`,
        description: `Request workflow completed with status: ${finalStatus}`,
        actor: {
          type: 'system',
          name: 'System'
        },
        data: {
          finalStatus,
          actualApprovalTime: request.actualApprovalTime,
          totalApprovalLevels: request.totalApprovalLevels,
          currentApprovalLevel: request.currentApprovalLevel
        },
        icon: finalStatus === 'approved' ? 'check-circle' : 'x-circle',
        color: finalStatus === 'approved' ? 'green' : 'red'
      });
    }

    // Request cancelled
    if (request.cancelledAt) {
      events.push({
        id: `request-cancelled-${request.id}`,
        type: 'request_cancelled',
        category: 'lifecycle',
        timestamp: request.cancelledAt,
        title: 'Request Cancelled',
        description: request.cancellationReason || 'Request was cancelled',
        actor: {
          type: 'system',
          name: 'Administrator'
        },
        data: {
          reason: request.cancellationReason
        },
        icon: 'ban',
        color: 'red'
      });
    }
  }

  /**
   * Add approval events to timeline
   */
  async addApprovalEvents(events, requestId) {
    const approvals = await ApprovalChain.findAll({
      where: { requestId },
      include: [
        {
          model: User,
          as: 'approver',
          attributes: ['username', 'email', 'role']
        },
        {
          model: User,
          as: 'delegatedUser',
          attributes: ['username', 'email', 'role'],
          required: false
        }
      ],
      order: [['createdAt', 'ASC']]
    });

    approvals.forEach(approval => {
      // Approval assignment
      events.push({
        id: `approval-assigned-${approval.id}`,
        type: 'approval_assigned',
        category: 'approval',
        timestamp: approval.createdAt,
        title: 'Approval Assigned',
        description: `Approval assigned to ${approval.approverName}`,
        actor: {
          type: 'system',
          name: 'Workflow Engine'
        },
        data: {
          approver: {
            id: approval.approverId,
            name: approval.approverName,
            role: approval.approverRole,
            email: approval.approverEmail
          },
          approvalOrder: approval.approvalOrder,
          estimatedDuration: approval.estimatedDuration,
          isParallel: approval.isParallel
        },
        icon: 'user-plus',
        color: 'blue'
      });

      // Approval action (if taken)
      if (approval.actionDate) {
        const actionType = approval.status;
        const actionColors = {
          'approved': 'green',
          'rejected': 'red',
          'delegated': 'yellow',
          'skipped': 'gray'
        };

        events.push({
          id: `approval-action-${approval.id}`,
          type: `approval_${actionType}`,
          category: 'approval',
          timestamp: approval.actionDate,
          title: `Request ${actionType.charAt(0).toUpperCase() + actionType.slice(1)}`,
          description: approval.comments || `Request ${actionType} by ${approval.approverName}`,
          actor: {
            type: 'user',
            name: approval.approverName,
            id: approval.approverId,
            role: approval.approverRole
          },
          data: {
            action: actionType,
            comments: approval.comments,
            signatureApplied: approval.signatureApplied,
            actualDuration: approval.actualDuration,
            estimatedDuration: approval.estimatedDuration,
            delegatedTo: approval.delegatedTo ? {
              id: approval.delegatedUser?.id,
              name: approval.delegatedUser?.username
            } : null
          },
          icon: this.getApprovalIcon(actionType),
          color: actionColors[actionType] || 'gray'
        });
      }

      // Delegation event
      if (approval.delegatedTo && approval.delegatedUser) {
        events.push({
          id: `approval-delegated-${approval.id}`,
          type: 'approval_delegated',
          category: 'approval',
          timestamp: approval.actionDate || approval.updatedAt,
          title: 'Approval Delegated',
          description: `Approval delegated from ${approval.approverName} to ${approval.delegatedUser.username}`,
          actor: {
            type: 'user',
            name: approval.approverName,
            id: approval.approverId
          },
          data: {
            originalApprover: {
              id: approval.approverId,
              name: approval.approverName
            },
            delegatedTo: {
              id: approval.delegatedUser.id,
              name: approval.delegatedUser.username
            },
            reason: approval.delegationReason
          },
          icon: 'arrow-right',
          color: 'yellow'
        });
      }

      // Reminder events (if any reminders were sent)
      if (approval.remindersSent > 0) {
        events.push({
          id: `approval-reminder-${approval.id}`,
          type: 'approval_reminder',
          category: 'system',
          timestamp: approval.lastReminderAt || approval.createdAt,
          title: 'Approval Reminder Sent',
          description: `Reminder sent to ${approval.approverName}`,
          actor: {
            type: 'system',
            name: 'Notification System'
          },
          data: {
            reminderCount: approval.remindersSent,
            approver: approval.approverName
          },
          icon: 'bell',
          color: 'orange'
        });
      }
    });
  }

  /**
   * Add comment events to timeline
   */
  async addCommentEvents(events, requestId, includeInternal, userRole) {
    const whereClause = { requestId };
    
    // Filter internal comments based on user role
    if (!includeInternal && userRole !== 'admin') {
      whereClause.isInternal = false;
    }

    const comments = await RequestComment.findAll({
      where: whereClause,
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['username', 'role'],
          required: false
        }
      ],
      order: [['createdAt', 'ASC']]
    });

    comments.forEach(comment => {
      events.push({
        id: `comment-${comment.id}`,
        type: 'comment_added',
        category: 'communication',
        timestamp: comment.createdAt,
        title: 'Comment Added',
        description: this.truncateText(comment.comment, 100),
        actor: {
          type: 'user',
          name: comment.userName,
          id: comment.userId,
          role: comment.userRole
        },
        data: {
          comment: comment.comment,
          commentType: comment.commentType,
          isInternal: comment.isInternal,
          attachments: comment.getAttachments(),
          isReply: comment.isReply(),
          isEdited: comment.isEdited
        },
        icon: 'message-square',
        color: comment.isInternal ? 'purple' : 'blue'
      });

      // Add edit event if comment was edited
      if (comment.isEdited && comment.editedAt) {
        events.push({
          id: `comment-edited-${comment.id}`,
          type: 'comment_edited',
          category: 'communication',
          timestamp: comment.editedAt,
          title: 'Comment Edited',
          description: `Comment by ${comment.userName} was edited`,
          actor: {
            type: 'user',
            name: comment.userName,
            id: comment.userId
          },
          data: {
            originalCommentId: comment.id
          },
          icon: 'edit',
          color: 'gray'
        });
      }
    });
  }

  /**
   * Add attachment events to timeline
   */
  async addAttachmentEvents(events, requestId) {
    const attachments = await RequestAttachment.findAll({
      where: { requestId },
      include: [
        {
          model: User,
          as: 'uploader',
          attributes: ['username', 'role'],
          required: false
        }
      ],
      order: [['createdAt', 'ASC']]
    });

    attachments.forEach(attachment => {
      events.push({
        id: `attachment-${attachment.id}`,
        type: 'attachment_added',
        category: 'attachment',
        timestamp: attachment.createdAt,
        title: 'File Attached',
        description: `${attachment.originalName} (${attachment.getFileSizeFormatted()})`,
        actor: {
          type: 'user',
          name: attachment.uploadedByName,
          id: attachment.uploadedBy
        },
        data: {
          fileName: attachment.originalName,
          fileSize: attachment.fileSize,
          fileSizeFormatted: attachment.getFileSizeFormatted(),
          mimeType: attachment.mimeType,
          attachmentType: attachment.attachmentType,
          isPublic: attachment.isPublic,
          description: attachment.description
        },
        icon: attachment.isImage() ? 'image' : 'file',
        color: 'green'
      });
    });
  }

  /**
   * Add system events to timeline
   */
  async addSystemEvents(events, request) {
    // Status transitions (inferred from other events)
    const statusTransitions = this.inferStatusTransitions(events, request);
    
    statusTransitions.forEach(transition => {
      events.push({
        id: `status-${transition.from}-${transition.to}-${Date.now()}`,
        type: 'status_changed',
        category: 'system',
        timestamp: transition.timestamp,
        title: 'Status Changed',
        description: `Status changed from ${transition.from} to ${transition.to}`,
        actor: {
          type: 'system',
          name: 'Workflow Engine'
        },
        data: {
          fromStatus: transition.from,
          toStatus: transition.to,
          trigger: transition.trigger
        },
        icon: 'refresh-cw',
        color: 'blue'
      });
    });

    // Assignment changes
    if (request.assignedTo) {
      events.push({
        id: `assignment-${request.assignedTo}-${Date.now()}`,
        type: 'request_assigned',
        category: 'system',
        timestamp: request.submittedAt || request.createdAt,
        title: 'Request Assigned',
        description: 'Request assigned for approval',
        actor: {
          type: 'system',
          name: 'Workflow Engine'
        },
        data: {
          assignedTo: request.assignedTo
        },
        icon: 'user-check',
        color: 'blue'
      });
    }
  }

  /**
   * Infer status transitions from events
   */
  inferStatusTransitions(events, request) {
    const transitions = [];
    const statusChanges = [
      { from: 'draft', to: 'pending', trigger: 'submission' },
      { from: 'pending', to: 'in_review', trigger: 'approval_started' },
      { from: 'in_review', to: 'approved', trigger: 'final_approval' },
      { from: 'in_review', to: 'rejected', trigger: 'rejection' },
      { from: 'pending', to: 'cancelled', trigger: 'cancellation' },
      { from: 'in_review', to: 'cancelled', trigger: 'cancellation' }
    ];

    // Find events that would trigger status changes
    events.forEach(event => {
      switch (event.type) {
        case 'request_submitted':
          transitions.push({
            from: 'draft',
            to: 'pending',
            trigger: 'submission',
            timestamp: event.timestamp
          });
          break;
        case 'approval_approved':
          if (request.status === 'approved') {
            transitions.push({
              from: 'in_review',
              to: 'approved',
              trigger: 'final_approval',
              timestamp: event.timestamp
            });
          } else {
            transitions.push({
              from: 'pending',
              to: 'in_review',
              trigger: 'approval_progress',
              timestamp: event.timestamp
            });
          }
          break;
        case 'approval_rejected':
          transitions.push({
            from: 'in_review',
            to: 'rejected',
            trigger: 'rejection',
            timestamp: event.timestamp
          });
          break;
        case 'request_cancelled':
          transitions.push({
            from: request.status === 'pending' ? 'pending' : 'in_review',
            to: 'cancelled',
            trigger: 'cancellation',
            timestamp: event.timestamp
          });
          break;
      }
    });

    return transitions;
  }

  /**
   * Add duration calculations between events
   */
  addDurationCalculations(events) {
    for (let i = 1; i < events.length; i++) {
      const currentEvent = events[i];
      const previousEvent = events[i - 1];
      
      const duration = new Date(currentEvent.timestamp) - new Date(previousEvent.timestamp);
      currentEvent.durationFromPrevious = {
        milliseconds: duration,
        hours: Math.round(duration / (1000 * 60 * 60) * 10) / 10,
        days: Math.round(duration / (1000 * 60 * 60 * 24) * 10) / 10,
        humanReadable: this.formatDuration(duration)
      };
    }
  }

  /**
   * Generate timeline statistics
   */
  generateTimelineStatistics(events, request) {
    const stats = {
      totalEvents: events.length,
      eventsByCategory: {},
      eventsByType: {},
      timeline: {
        created: request.createdAt,
        submitted: request.submittedAt,
        completed: request.completedAt,
        totalDuration: null,
        submissionToApproval: null,
        approvalDuration: null
      },
      approvals: {
        totalApprovers: 0,
        completedApprovals: 0,
        pendingApprovals: 0,
        averageApprovalTime: 0,
        fastestApproval: null,
        slowestApproval: null
      },
      communication: {
        totalComments: 0,
        internalComments: 0,
        publicComments: 0,
        totalAttachments: 0
      }
    };

    // Count events by category and type
    events.forEach(event => {
      stats.eventsByCategory[event.category] = (stats.eventsByCategory[event.category] || 0) + 1;
      stats.eventsByType[event.type] = (stats.eventsByType[event.type] || 0) + 1;

      // Count communication events
      if (event.type === 'comment_added') {
        stats.communication.totalComments++;
        if (event.data.isInternal) {
          stats.communication.internalComments++;
        } else {
          stats.communication.publicComments++;
        }
      }

      if (event.type === 'attachment_added') {
        stats.communication.totalAttachments++;
      }
    });

    // Calculate timeline durations
    if (request.createdAt && request.completedAt) {
      stats.timeline.totalDuration = new Date(request.completedAt) - new Date(request.createdAt);
    }

    if (request.submittedAt) {
      if (request.createdAt) {
        stats.timeline.submissionToApproval = new Date(request.submittedAt) - new Date(request.createdAt);
      }
      if (request.completedAt) {
        stats.timeline.approvalDuration = new Date(request.completedAt) - new Date(request.submittedAt);
      }
    }

    // Calculate approval statistics
    const approvalEvents = events.filter(e => e.type.startsWith('approval_') && e.type !== 'approval_assigned');
    const approvalActions = events.filter(e => ['approval_approved', 'approval_rejected'].includes(e.type));
    
    stats.approvals.totalApprovers = events.filter(e => e.type === 'approval_assigned').length;
    stats.approvals.completedApprovals = approvalActions.length;
    stats.approvals.pendingApprovals = stats.approvals.totalApprovers - stats.approvals.completedApprovals;

    if (approvalActions.length > 0) {
      const approvalTimes = approvalActions
        .filter(event => event.data.actualDuration)
        .map(event => event.data.actualDuration);

      if (approvalTimes.length > 0) {
        stats.approvals.averageApprovalTime = approvalTimes.reduce((sum, time) => sum + time, 0) / approvalTimes.length;
        stats.approvals.fastestApproval = Math.min(...approvalTimes);
        stats.approvals.slowestApproval = Math.max(...approvalTimes);
      }
    }

    return stats;
  }

  /**
   * Get approval icon based on action type
   */
  getApprovalIcon(actionType) {
    const icons = {
      'approved': 'check',
      'rejected': 'x',
      'delegated': 'arrow-right',
      'skipped': 'skip-forward',
      'auto_approved': 'zap'
    };
    return icons[actionType] || 'circle';
  }

  /**
   * Truncate text for display
   */
  truncateText(text, maxLength) {
    if (!text || text.length <= maxLength) return text;
    return text.substring(0, maxLength) + '...';
  }

  /**
   * Format duration in human-readable format
   */
  formatDuration(milliseconds) {
    const seconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) {
      return `${days}d ${hours % 24}h`;
    } else if (hours > 0) {
      return `${hours}h ${minutes % 60}m`;
    } else if (minutes > 0) {
      return `${minutes}m ${seconds % 60}s`;
    } else {
      return `${seconds}s`;
    }
  }

  /**
   * Export timeline to different formats
   */
  async exportTimeline(requestId, format = 'json', options = {}) {
    try {
      const timeline = await this.generateTimeline(requestId, options);
      
      if (!timeline.success) {
        return timeline;
      }

      switch (format.toLowerCase()) {
        case 'json':
          return {
            success: true,
            data: timeline.timeline,
            format: 'json'
          };

        case 'csv':
          return {
            success: true,
            data: this.convertToCSV(timeline.timeline.events),
            format: 'csv',
            filename: `request-${timeline.timeline.requestNumber}-timeline.csv`
          };

        case 'html':
          return {
            success: true,
            data: this.convertToHTML(timeline.timeline),
            format: 'html',
            filename: `request-${timeline.timeline.requestNumber}-timeline.html`
          };

        default:
          return { success: false, error: 'Unsupported export format' };
      }

    } catch (error) {
      logger.error('Timeline export error:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Convert timeline events to CSV format
   */
  convertToCSV(events) {
    const headers = [
      'Timestamp',
      'Type',
      'Category',
      'Title',
      'Description',
      'Actor',
      'Duration from Previous'
    ];

    const csvRows = [headers.join(',')];

    events.forEach(event => {
      const row = [
        new Date(event.timestamp).toISOString(),
        event.type,
        event.category,
        `"${event.title}"`,
        `"${event.description.replace(/"/g, '""')}"`,
        event.actor.name,
        event.durationFromPrevious ? event.durationFromPrevious.humanReadable : ''
      ];
      csvRows.push(row.join(','));
    });

    return csvRows.join('\n');
  }

  /**
   * Convert timeline to HTML format
   */
  convertToHTML(timeline) {
    const html = `
<!DOCTYPE html>
<html>
<head>
    <title>Request Timeline - ${timeline.requestNumber}</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 20px; }
        .header { border-bottom: 2px solid #333; padding-bottom: 10px; margin-bottom: 20px; }
        .event { margin: 10px 0; padding: 10px; border-left: 4px solid #ccc; }
        .event.lifecycle { border-left-color: #007bff; }
        .event.approval { border-left-color: #28a745; }
        .event.communication { border-left-color: #17a2b8; }
        .event.attachment { border-left-color: #ffc107; }
        .event.system { border-left-color: #6c757d; }
        .timestamp { color: #666; font-size: 0.9em; }
        .actor { font-weight: bold; }
        .stats { background: #f8f9fa; padding: 15px; border-radius: 5px; margin-top: 20px; }
    </style>
</head>
<body>
    <div class="header">
        <h1>Request Timeline</h1>
        <p><strong>Request:</strong> ${timeline.requestNumber} - ${timeline.title}</p>
        <p><strong>Status:</strong> ${timeline.status}</p>
        <p><strong>Generated:</strong> ${new Date(timeline.generated).toLocaleString()}</p>
    </div>
    
    <div class="events">
        ${timeline.events.map(event => `
            <div class="event ${event.category}">
                <div class="timestamp">${new Date(event.timestamp).toLocaleString()}</div>
                <h3>${event.title}</h3>
                <p>${event.description}</p>
                <p class="actor">Actor: ${event.actor.name}</p>
                ${event.durationFromPrevious ? `<p><em>Duration from previous: ${event.durationFromPrevious.humanReadable}</em></p>` : ''}
            </div>
        `).join('')}
    </div>

    <div class="stats">
        <h2>Timeline Statistics</h2>
        <p><strong>Total Events:</strong> ${timeline.statistics.totalEvents}</p>
        <p><strong>Total Comments:</strong> ${timeline.statistics.communication.totalComments}</p>
        <p><strong>Total Attachments:</strong> ${timeline.statistics.communication.totalAttachments}</p>
        <p><strong>Completed Approvals:</strong> ${timeline.statistics.approvals.completedApprovals}/${timeline.statistics.approvals.totalApprovers}</p>
    </div>
</body>
</html>`;

    return html;
  }

  /**
   * Get timeline comparison between requests
   */
  async compareTimelines(requestIds, options = {}) {
    try {
      const timelines = [];

      for (const requestId of requestIds) {
        const timeline = await this.generateTimeline(requestId, options);
        if (timeline.success) {
          timelines.push(timeline.timeline);
        }
      }

      if (timelines.length === 0) {
        return { success: false, error: 'No valid timelines found' };
      }

      // Generate comparison metrics
      const comparison = {
        requests: timelines.map(t => ({
          requestId: t.requestId,
          requestNumber: t.requestNumber,
          status: t.status,
          totalEvents: t.statistics.totalEvents,
          totalDuration: t.statistics.timeline.totalDuration,
          approvalDuration: t.statistics.timeline.approvalDuration,
          completedApprovals: t.statistics.approvals.completedApprovals,
          totalApprovers: t.statistics.approvals.totalApprovers
        })),
        averages: this.calculateComparisonAverages(timelines),
        insights: this.generateComparisonInsights(timelines)
      };

      return {
        success: true,
        comparison
      };

    } catch (error) {
      logger.error('Timeline comparison error:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Calculate averages for timeline comparison
   */
  calculateComparisonAverages(timelines) {
    const validDurations = timelines
      .map(t => t.statistics.timeline.totalDuration)
      .filter(d => d !== null);

    const validApprovalDurations = timelines
      .map(t => t.statistics.timeline.approvalDuration)
      .filter(d => d !== null);

    return {
      averageTotalDuration: validDurations.length > 0 
        ? validDurations.reduce((sum, d) => sum + d, 0) / validDurations.length 
        : null,
      averageApprovalDuration: validApprovalDurations.length > 0
        ? validApprovalDurations.reduce((sum, d) => sum + d, 0) / validApprovalDurations.length
        : null,
      averageEvents: timelines.reduce((sum, t) => sum + t.statistics.totalEvents, 0) / timelines.length,
      averageApprovals: timelines.reduce((sum, t) => sum + t.statistics.approvals.totalApprovers, 0) / timelines.length
    };
  }

  /**
   * Generate insights from timeline comparison
   */
  generateComparisonInsights(timelines) {
    const insights = [];

    // Find fastest and slowest requests
    const durationsWithIds = timelines
      .filter(t => t.statistics.timeline.totalDuration)
      .map(t => ({
        requestNumber: t.requestNumber,
        duration: t.statistics.timeline.totalDuration
      }));

    if (durationsWithIds.length > 1) {
      const fastest = durationsWithIds.reduce((min, current) => 
        current.duration < min.duration ? current : min
      );
      const slowest = durationsWithIds.reduce((max, current) => 
        current.duration > max.duration ? current : max
      );

      insights.push({
        type: 'performance',
        title: 'Duration Range',
        description: `Fastest: ${fastest.requestNumber} (${this.formatDuration(fastest.duration)}), Slowest: ${slowest.requestNumber} (${this.formatDuration(slowest.duration)})`
      });
    }

    // Identify patterns in approval counts
    const approvalCounts = timelines.map(t => t.statistics.approvals.totalApprovers);
    const uniqueCounts = [...new Set(approvalCounts)];
    
    if (uniqueCounts.length > 1) {
      insights.push({
        type: 'workflow',
        title: 'Approval Variations',
        description: `Different approval counts detected: ${uniqueCounts.join(', ')} approvers`
      });
    }

    return insights;
  }
}

module.exports = new RequestTimelineService();
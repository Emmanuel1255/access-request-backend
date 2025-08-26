// src/models/RequestComment.js
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const RequestComment = sequelize.define('RequestComment', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    requestId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'requests',
        key: 'id',
      },
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    userName: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    userRole: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    comment: {
      type: DataTypes.TEXT,
      allowNull: false,
      validate: {
        notEmpty: true,
        len: [1, 2000],
      },
    },
    commentType: {
      type: DataTypes.STRING(50),
      defaultValue: 'general',
      validate: {
        isIn: [['general', 'approval', 'rejection', 'clarification', 'system', 'escalation']],
      },
    },
    isInternal: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    attachments: {
      type: DataTypes.TEXT, // JSON array of file paths
      allowNull: true,
      defaultValue: '[]',
    },
    parentCommentId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'request_comments',
        key: 'id',
      },
    },
    isEdited: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    editedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    metadata: {
      type: DataTypes.TEXT, // JSON for additional data
      allowNull: true,
      defaultValue: '{}',
    },
  }, {
    tableName: 'request_comments',
    indexes: [
      { fields: ['requestId'] },
      { fields: ['userId'] },
      { fields: ['commentType'] },
      { fields: ['isInternal'] },
      { fields: ['parentCommentId'] },
      { fields: ['requestId', 'createdAt'] }, // Composite index for timeline
    ],
  });

  // Instance methods
  RequestComment.prototype.getAttachments = function() {
    try {
      return JSON.parse(this.attachments || '[]');
    } catch (error) {
      return [];
    }
  };

  RequestComment.prototype.setAttachments = function(attachmentList) {
    this.attachments = JSON.stringify(attachmentList);
  };

  RequestComment.prototype.getMetadata = function() {
    try {
      return JSON.parse(this.metadata || '{}');
    } catch (error) {
      return {};
    }
  };

  RequestComment.prototype.setMetadata = function(data) {
    this.metadata = JSON.stringify(data);
  };

  RequestComment.prototype.canEdit = function(userId) {
    return this.userId === userId && !this.isEdited;
  };

  RequestComment.prototype.isReply = function() {
    return this.parentCommentId !== null;
  };

  return RequestComment;
};
// src/models/index.js (Corrected for Sprint 4 Week 1)
const sequelize = require('../config/database');

// Import model definitions
const UserModel = require('./User');
const OTPCodeModel = require('./OTPCode');
const FormTemplateModel = require('./FormTemplate');
const ApprovalConfigModel = require('./ApprovalConfig');
const TemplateCategoryModel = require('./TemplateCategory');
const RequestModel = require('./Request');
const ApprovalChainModel = require('./ApprovalChain');
const RequestCommentModel = require('./RequestComment');
const RequestAttachmentModel = require('./RequestAttachment');
const AccessLogModel = require('./AccessLog');

// NEW: Import notification models with FIXED Notification model
const Notification = require('./Notification')(sequelize);
const InAppNotification = require('./InAppNotification')(sequelize);
const NotificationTemplate = require('./NotificationTemplate')(sequelize);


// Initialize existing models
const User = UserModel(sequelize);
const OTPCode = OTPCodeModel(sequelize);
const FormTemplate = FormTemplateModel(sequelize);
const ApprovalConfig = ApprovalConfigModel(sequelize);
const TemplateCategory = TemplateCategoryModel(sequelize);
const Request = RequestModel(sequelize);
const ApprovalChain = ApprovalChainModel(sequelize);
const RequestComment = RequestCommentModel(sequelize);
const RequestAttachment = RequestAttachmentModel(sequelize);
const AccessLog = AccessLogModel(sequelize);

// Define associations

// User associations
User.hasMany(OTPCode, { foreignKey: 'userId', as: 'otpCodes' });
User.hasMany(FormTemplate, { foreignKey: 'createdBy', as: 'createdTemplates' });
User.hasMany(Request, { foreignKey: 'requesterId', as: 'requests' });
User.hasMany(Request, { foreignKey: 'assignedTo', as: 'assignedRequests' });
User.hasMany(ApprovalChain, { foreignKey: 'approverId', as: 'approvals' });
User.hasMany(ApprovalChain, { foreignKey: 'delegatedTo', as: 'delegatedApprovals' });
User.hasMany(RequestComment, { foreignKey: 'userId', as: 'comments' });
User.hasMany(RequestAttachment, { foreignKey: 'uploadedBy', as: 'uploadedAttachments' });

// NEW: User notification associations
User.hasMany(NotificationTemplate, { foreignKey: 'createdBy', as: 'createdNotificationTemplates' });
User.hasMany(Notification, { foreignKey: 'userId', as: 'notifications' });
User.hasMany(InAppNotification, { foreignKey: 'userId', as: 'inAppNotifications' });

// OTP associations
OTPCode.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// Form template associations
FormTemplate.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });
FormTemplate.hasOne(ApprovalConfig, { foreignKey: 'templateId', as: 'approvalConfig' });
FormTemplate.hasMany(Request, { foreignKey: 'templateId', as: 'requests' });

// Approval config associations
ApprovalConfig.belongsTo(FormTemplate, { foreignKey: 'templateId', as: 'template' });

// Template category associations
TemplateCategory.hasMany(FormTemplate, { foreignKey: 'category', sourceKey: 'name', as: 'templates' });
FormTemplate.belongsTo(TemplateCategory, { foreignKey: 'category', targetKey: 'name', as: 'categoryInfo' });

// Request associations
Request.belongsTo(FormTemplate, { foreignKey: 'templateId', as: 'template' });
Request.belongsTo(User, { foreignKey: 'requesterId', as: 'requester' });
Request.belongsTo(User, { foreignKey: 'assignedTo', as: 'assignedUser' });
Request.hasMany(ApprovalChain, { foreignKey: 'requestId', as: 'approvalChain' });
Request.hasMany(RequestComment, { foreignKey: 'requestId', as: 'comments' });
Request.hasMany(RequestAttachment, { foreignKey: 'requestId', as: 'requestAttachments' });

// Approval chain associations
ApprovalChain.belongsTo(Request, { foreignKey: 'requestId', as: 'request' });
ApprovalChain.belongsTo(User, { foreignKey: 'approverId', as: 'approver' });
ApprovalChain.belongsTo(User, { foreignKey: 'delegatedTo', as: 'delegatedUser' });

// Request comment associations
RequestComment.belongsTo(Request, { foreignKey: 'requestId', as: 'request' });
RequestComment.belongsTo(User, { foreignKey: 'userId', as: 'user' });
RequestComment.belongsTo(RequestComment, { foreignKey: 'parentCommentId', as: 'parentComment' });
RequestComment.hasMany(RequestComment, { foreignKey: 'parentCommentId', as: 'replies' });

// Request attachment associations
RequestAttachment.belongsTo(Request, { foreignKey: 'requestId', as: 'request' });
RequestAttachment.belongsTo(User, { foreignKey: 'uploadedBy', as: 'uploader' });

// NEW: Notification Template associations
NotificationTemplate.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });

// NEW: Notification associations (FIXED)
Notification.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// NEW: In-app notification associations
InAppNotification.belongsTo(User, { foreignKey: 'userId', as: 'user' });
InAppNotification.belongsTo(Notification, { foreignKey: 'notificationId', as: 'notification' });

// NEW: Reverse notification associations
Notification.hasMany(InAppNotification, { foreignKey: 'notificationId', as: 'inAppNotifications' });

AccessLog.belongsTo(Request, { foreignKey: 'requestId', as: 'request' });
AccessLog.belongsTo(User, { foreignKey: 'userId', as: 'user' });
AccessLog.belongsTo(User, { foreignKey: 'guardId', as: 'guard' });

Request.hasMany(AccessLog, { foreignKey: 'requestId', as: 'accessLogs' });
User.hasMany(AccessLog, { foreignKey: 'userId', as: 'accessLogs' });


// Export models and sequelize instance
module.exports = {
  sequelize,
  User,
  OTPCode,
  FormTemplate,
  ApprovalConfig,
  TemplateCategory,
  Request,
  ApprovalChain,
  RequestComment,
  RequestAttachment,
  Notification,
  InAppNotification,
  NotificationTemplate,
  AccessLog,
};
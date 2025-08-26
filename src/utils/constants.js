// src/utils/constants.js
module.exports = {
    USER_ROLES: {
      ADMIN: 'admin',
      MANAGER: 'manager', 
      APPROVER: 'approver',
      USER: 'user',
    },
    
    AUTH_TYPES: {
      LOCAL: 'local',
      AD: 'ad',
    },
    
    OTP_TYPES: {
      LOGIN: 'login',
      RESET: 'reset',
      VERIFICATION: 'verification',
    },
    
    REQUEST_STATUS: {
      DRAFT: 'draft',
      PENDING: 'pending',
      APPROVED: 'approved',
      REJECTED: 'rejected',
      CANCELLED: 'cancelled',
    },
    
    REQUEST_PRIORITY: {
      LOW: 'low',
      NORMAL: 'normal',
      HIGH: 'high',
      URGENT: 'urgent',
    },
  };
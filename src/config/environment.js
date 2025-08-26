// src/config/environment.js
require('dotenv').config();

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: process.env.PORT || 5000,
  apiBaseUrl: process.env.API_BASE_URL || 'http://localhost:5000',
  
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 1433,
    database: process.env.DB_NAME || 'request_approval_db',
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    dialect: process.env.DB_DIALECT || 'mssql',
  },
  
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '24h',
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },
  
  ad: {
    url: process.env.AD_URL || 'ldap://africell.sl',
    domain: process.env.AD_DOMAIN || 'africell.sl',
    baseDN: process.env.AD_BASE_DN || 'OU=SL-Domain,DC=africell,DC=sl',
    serviceUsername: process.env.AD_USERNAME,
    servicePassword: process.env.AD_PASSWORD,
  },
  
  upload: {
    maxFileSize: parseInt(process.env.MAX_FILE_SIZE) || 52428800, // 50MB
    uploadDir: process.env.UPLOAD_DIR || './uploads',
  },
  
  otp: {
    length: parseInt(process.env.OTP_LENGTH) || 6,
    expiryMinutes: parseInt(process.env.OTP_EXPIRY_MINUTES) || 5,
    maxAttempts: parseInt(process.env.OTP_MAX_ATTEMPTS) || 3,
  },
};
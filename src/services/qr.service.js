// src/services/qr.service.js
const QRCode = require('qrcode');
const crypto = require('crypto');
const { Request, AccessLog, User } = require('../models');
const logger = require('../utils/logger');
const path = require('path');
const fs = require('fs').promises;

class QRService {
  constructor() {
    this.config = {
      errorCorrectionLevel: process.env.QR_CODE_ERROR_CORRECTION || 'M',
      type: 'png',
      quality: 0.92,
      margin: 1,
      color: {
        dark: '#000000',
        light: '#FFFFFF'
      },
      width: parseInt(process.env.QR_CODE_SIZE) || 200
    };

    this.accessCodeLength = parseInt(process.env.ACCESS_CODE_LENGTH) || 12;
    this.accessCodeExpiryHours = parseInt(process.env.ACCESS_CODE_EXPIRY_HOURS) || 24;
    this.qrStoragePath = path.join(process.cwd(), 'uploads', 'qr-codes');
    this.baseUrl = process.env.FRONTEND_URL || 'http://localhost:3001';
    
    // Ensure QR storage directory exists
    this.ensureQRDirectory();
  }

  /**
   * Ensure QR code storage directory exists
   */
  async ensureQRDirectory() {
    try {
      await fs.mkdir(this.qrStoragePath, { recursive: true });
    } catch (error) {
      logger.error('Failed to create QR storage directory:', error);
    }
  }

  /**
   * Generate QR code for approved request
   */
  async generateRequestQR(requestId) {
    try {
      const request = await Request.findByPk(requestId, {
        include: [
          {
            model: User,
            as: 'requester',
            attributes: ['id', 'username', 'email']
          }
        ]
      });

      if (!request) {
        return { success: false, error: 'Request not found' };
      }

      if (request.status !== 'approved') {
        return { success: false, error: 'QR codes can only be generated for approved requests' };
      }

      // Generate secure access code
      const accessCode = this.generateAccessCode();
      const expiryDate = new Date(Date.now() + this.accessCodeExpiryHours * 60 * 60 * 1000);

      // Create QR data structure
      const qrData = {
        type: 'access_request',
        requestId: request.id,
        requestNumber: request.requestNumber,
        accessCode: accessCode,
        userId: request.requesterId,
        username: request.requester.username,
        issuedAt: new Date().toISOString(),
        expiresAt: expiryDate.toISOString(),
        version: '1.0',
        signature: this.generateSignature({
          requestId: request.id,
          accessCode: accessCode,
          userId: request.requesterId,
          expiresAt: expiryDate.toISOString()
        })
      };

      // Generate QR code
      const qrCodeBuffer = await QRCode.toBuffer(JSON.stringify(qrData), this.config);
      
      // Save QR code to file
      const filename = `qr_${request.requestNumber}_${accessCode}.png`;
      const filepath = path.join(this.qrStoragePath, filename);
      await fs.writeFile(filepath, qrCodeBuffer);

      // Update request with QR information
      const qrInfo = {
        accessCode: accessCode,
        qrCodePath: filepath,
        qrCodeUrl: `/api/qr-codes/${filename}`,
        expiresAt: expiryDate,
        generatedAt: new Date(),
        isActive: true
      };

      await request.update({
        qrCodeData: JSON.stringify(qrInfo)
      });

      logger.info(`QR code generated for request ${request.requestNumber}`);

      return {
        success: true,
        qrCode: {
          accessCode: accessCode,
          filename: filename,
          filepath: filepath,
          url: qrInfo.qrCodeUrl,
          expiresAt: expiryDate,
          qrData: qrData
        }
      };

    } catch (error) {
      logger.error('QR code generation failed:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Generate verification QR for access control
   */
  async generateVerificationQR(accessData) {
    try {
      const {
        accessPoint,
        accessType = 'physical_entry',
        facilityId,
        gateId,
        validFor = 24 // hours
      } = accessData;

      const verificationCode = this.generateAccessCode();
      const expiryDate = new Date(Date.now() + validFor * 60 * 60 * 1000);

      const qrData = {
        type: 'access_verification',
        verificationCode: verificationCode,
        accessPoint: accessPoint,
        accessType: accessType,
        facilityId: facilityId,
        gateId: gateId,
        issuedAt: new Date().toISOString(),
        expiresAt: expiryDate.toISOString(),
        verifyUrl: `${this.baseUrl}/verify/${verificationCode}`,
        signature: this.generateSignature({
          verificationCode: verificationCode,
          accessPoint: accessPoint,
          expiresAt: expiryDate.toISOString()
        })
      };

      const qrCodeBuffer = await QRCode.toBuffer(JSON.stringify(qrData), this.config);
      
      const filename = `verify_${accessPoint}_${verificationCode}.png`;
      const filepath = path.join(this.qrStoragePath, filename);
      await fs.writeFile(filepath, qrCodeBuffer);

      return {
        success: true,
        qrCode: {
          verificationCode: verificationCode,
          filename: filename,
          filepath: filepath,
          url: `/api/qr-codes/${filename}`,
          expiresAt: expiryDate,
          qrData: qrData
        }
      };

    } catch (error) {
      logger.error('Verification QR generation failed:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Verify QR code data
   */
  async verifyQRCode(qrDataString, scanContext = {}) {
    try {
      let qrData;
      try {
        qrData = JSON.parse(qrDataString);
      } catch (error) {
        return { success: false, error: 'Invalid QR code format' };
      }

      // Validate QR data structure
      const validation = this.validateQRStructure(qrData);
      if (!validation.valid) {
        return { success: false, error: validation.error };
      }

      // Check expiry
      if (new Date() > new Date(qrData.expiresAt)) {
        return { success: false, error: 'QR code has expired' };
      }

      // Verify signature
      const signatureValid = this.verifySignature(qrData);
      if (!signatureValid) {
        return { success: false, error: 'Invalid QR code signature' };
      }

      // Handle different QR types
      switch (qrData.type) {
        case 'access_request':
          return await this.verifyAccessRequestQR(qrData, scanContext);
        case 'access_verification':
          return await this.verifyAccessVerificationQR(qrData, scanContext);
        default:
          return { success: false, error: 'Unknown QR code type' };
      }

    } catch (error) {
      logger.error('QR code verification failed:', error);
      return { success: false, error: 'Verification failed' };
    }
  }

  /**
   * Verify access request QR code
   */
  async verifyAccessRequestQR(qrData, scanContext) {
    try {
      const { requestId, accessCode, userId } = qrData;

      // Get request details
      const request = await Request.findByPk(requestId, {
        include: [
          {
            model: User,
            as: 'requester',
            attributes: ['id', 'username', 'email', 'phoneNumber']
          }
        ]
      });

      if (!request) {
        return { success: false, error: 'Request not found' };
      }

      if (request.status !== 'approved') {
        return { success: false, error: 'Request is not approved' };
      }

      // Verify QR code is still active
      const qrInfo = request.getQRCodeInfo();
      if (!qrInfo || !qrInfo.isActive || qrInfo.accessCode !== accessCode) {
        return { success: false, error: 'QR code is no longer valid' };
      }

      // Check if access has already been used (if single-use)
      const existingAccess = await AccessLog.findOne({
        where: {
          requestId,
          accessCode,
          accessResult: 'granted'
        }
      });

      // For demo purposes, allow multiple uses
      // In production, you might want to limit based on request type
      const allowMultipleUse = true;

      if (existingAccess && !allowMultipleUse) {
        return { success: false, error: 'Access code has already been used' };
      }

      return {
        success: true,
        accessGranted: true,
        requestInfo: {
          id: request.id,
          requestNumber: request.requestNumber,
          title: request.title,
          status: request.status,
          requester: {
            id: request.requester.id,
            username: request.requester.username,
            email: request.requester.email
          },
          qrInfo: qrInfo
        }
      };

    } catch (error) {
      logger.error('Access request QR verification failed:', error);
      return { success: false, error: 'Verification failed' };
    }
  }

  /**
   * Verify access verification QR code
   */
  async verifyAccessVerificationQR(qrData, scanContext) {
    try {
      const { verificationCode, accessPoint, accessType } = qrData;

      return {
        success: true,
        verified: true,
        accessInfo: {
          verificationCode,
          accessPoint,
          accessType,
          scannedAt: new Date().toISOString(),
          scanContext
        }
      };

    } catch (error) {
      logger.error('Access verification QR verification failed:', error);
      return { success: false, error: 'Verification failed' };
    }
  }

  /**
   * Process access attempt with QR scan
   */
  async processAccessAttempt(qrDataString, accessContext) {
    try {
      const {
        accessPoint,
        accessType = 'physical_entry',
        guardId = null,
        guardName = null,
        facilityId = null,
        gateId = null,
        ipAddress = null,
        userAgent = null,
        deviceInfo = {},
        location = {},
        notes = ''
      } = accessContext;

      // First verify the QR code
      const verification = await this.verifyQRCode(qrDataString, accessContext);
      
      if (!verification.success) {
        // Log denied access
        await this.logAccessAttempt({
          accessCode: 'invalid',
          accessPoint,
          accessType,
          accessResult: 'denied',
          denialReason: verification.error,
          guardId,
          guardName,
          facilityId,
          gateId,
          ipAddress,
          userAgent,
          deviceInfo,
          location,
          notes
        });

        return verification;
      }

      // Extract QR data
      const qrData = JSON.parse(qrDataString);
      const { requestId, accessCode, userId } = qrData;

      // Log successful access
      const accessLog = await this.logAccessAttempt({
        requestId,
        userId,
        accessCode,
        accessPoint,
        accessType,
        accessResult: 'granted',
        guardId,
        guardName,
        facilityId,
        gateId,
        ipAddress,
        userAgent,
        deviceInfo,
        location,
        notes
      });

      return {
        ...verification,
        accessLogId: accessLog.id,
        sessionId: accessLog.sessionId
      };

    } catch (error) {
      logger.error('Access attempt processing failed:', error);
      return { success: false, error: 'Processing failed' };
    }
  }

  /**
   * Log access attempt
   */
  async logAccessAttempt(accessData) {
    try {
      const accessLog = await AccessLog.create({
        requestId: accessData.requestId || null,
        userId: accessData.userId || null,
        accessCode: accessData.accessCode,
        accessType: accessData.accessType,
        accessPoint: accessData.accessPoint,
        accessResult: accessData.accessResult,
        guardId: accessData.guardId,
        guardName: accessData.guardName,
        facilityId: accessData.facilityId,
        gateId: accessData.gateId,
        ipAddress: accessData.ipAddress,
        userAgent: accessData.userAgent,
        denialReason: accessData.denialReason || null,
        notes: accessData.notes || null,
        deviceInfo: JSON.stringify(accessData.deviceInfo || {}),
        location: JSON.stringify(accessData.location || {}),
        entryTime: new Date()
      });

      logger.info(`Access ${accessData.accessResult}: ${accessData.accessCode} at ${accessData.accessPoint}`);
      
      return accessLog;

    } catch (error) {
      logger.error('Failed to log access attempt:', error);
      throw error;
    }
  }

  /**
   * Generate secure access code
   */
  generateAccessCode() {
    const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    
    for (let i = 0; i < this.accessCodeLength; i++) {
      const randomIndex = crypto.randomInt(0, characters.length);
      result += characters[randomIndex];
    }
    
    return result;
  }

  /**
   * Generate signature for QR data
   */
  generateSignature(data) {
    const secret = process.env.QR_SIGNATURE_SECRET || 'default-qr-secret-change-this';
    const payload = JSON.stringify(data);
    return crypto.createHmac('sha256', secret).update(payload).digest('hex');
  }

  /**
   * Verify QR data signature
   */
  verifySignature(qrData) {
    const { signature, ...dataToVerify } = qrData;
    const expectedSignature = this.generateSignature(dataToVerify);
    return signature === expectedSignature;
  }

  /**
   * Validate QR data structure
   */
  validateQRStructure(qrData) {
    const requiredFields = ['type', 'issuedAt', 'expiresAt', 'signature'];
    
    for (const field of requiredFields) {
      if (!qrData[field]) {
        return { valid: false, error: `Missing required field: ${field}` };
      }
    }

    // Type-specific validation
    if (qrData.type === 'access_request') {
      const accessRequestFields = ['requestId', 'accessCode', 'userId'];
      for (const field of accessRequestFields) {
        if (!qrData[field]) {
          return { valid: false, error: `Missing access request field: ${field}` };
        }
      }
    }

    return { valid: true };
  }

  /**
   * Revoke QR code
   */
  async revokeQRCode(requestId, reason = 'Manual revocation') {
    try {
      const request = await Request.findByPk(requestId);
      if (!request) {
        return { success: false, error: 'Request not found' };
      }

      const qrInfo = request.getQRCodeInfo();
      if (!qrInfo) {
        return { success: false, error: 'No QR code found for this request' };
      }

      // Mark as inactive
      qrInfo.isActive = false;
      qrInfo.revokedAt = new Date();
      qrInfo.revocationReason = reason;

      await request.update({
        qrCodeData: JSON.stringify(qrInfo)
      });

      logger.info(`QR code revoked for request ${request.requestNumber}: ${reason}`);

      return { success: true, revoked: true };

    } catch (error) {
      logger.error('QR code revocation failed:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get QR code file
   */
  async getQRCodeFile(filename) {
    try {
      const filepath = path.join(this.qrStoragePath, filename);
      const fileData = await fs.readFile(filepath);
      return {
        success: true,
        data: fileData,
        contentType: 'image/png'
      };
    } catch (error) {
      logger.error('Failed to read QR code file:', error);
      return { success: false, error: 'File not found' };
    }
  }

  /**
   * Clean up expired QR codes
   */
  async cleanupExpiredQRCodes() {
    try {
      const requests = await Request.findAll({
        where: {
          qrCodeData: { [Op.not]: null }
        }
      });

      let cleanedCount = 0;

      for (const request of requests) {
        const qrInfo = request.getQRCodeInfo();
        if (qrInfo && qrInfo.expiresAt && new Date() > new Date(qrInfo.expiresAt)) {
          // Mark as expired
          qrInfo.isActive = false;
          qrInfo.expiredAt = new Date();

          await request.update({
            qrCodeData: JSON.stringify(qrInfo)
          });

          // Optionally delete file
          try {
            if (qrInfo.qrCodePath) {
              await fs.unlink(qrInfo.qrCodePath);
            }
          } catch (error) {
            // File might already be deleted, ignore error
          }

          cleanedCount++;
        }
      }

      logger.info(`Cleaned up ${cleanedCount} expired QR codes`);
      return { success: true, cleanedCount };

    } catch (error) {
      logger.error('QR cleanup failed:', error);
      return { success: false, error: error.message };
    }
  }
}

module.exports = new QRService();
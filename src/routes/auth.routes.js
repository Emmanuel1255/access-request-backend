// src/routes/auth.routes.js
const express = require('express');
const { AuthController, loginValidation, otpValidation, emailValidation, passwordResetValidation } = require('../controllers/auth.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { requireAdmin } = require('../middleware/rbac.middleware');

const router = express.Router();

// Public routes
router.post('/login/ad', loginValidation, AuthController.loginAD);
router.post('/login/local', loginValidation, AuthController.loginLocal);
router.post('/verify-otp', otpValidation, AuthController.verifyOTP);
router.post('/refresh-token', AuthController.refreshToken);
router.post('/forgot-password', emailValidation, AuthController.initiatePasswordReset);
router.post('/reset-password', passwordResetValidation, AuthController.resetPassword);

// Protected routes
router.post('/logout', authenticateToken, AuthController.logout);
router.get('/me', authenticateToken, AuthController.getCurrentUser);

// Admin only routes
router.get('/test-ad', authenticateToken, requireAdmin, AuthController.testADConnection);

module.exports = router;
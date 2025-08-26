// src/routes/users.routes.js
const express = require('express');
const { UsersController, userIdValidation, createUserValidation, updateUserValidation, toggleStatusValidation } = require('../controllers/users.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { requireAdmin, requireManager, requireOwnershipOrAdmin } = require('../middleware/rbac.middleware');

const router = express.Router();

// All routes require authentication
router.use(authenticateToken);

// List users (manager and above)
router.get('/', requireManager, UsersController.getUsers);

// User statistics (admin only)
router.get('/stats', requireAdmin, UsersController.getUserStats);

// Get user by ID (owner or admin)
router.get('/:userId', requireOwnershipOrAdmin('userId'), userIdValidation, UsersController.getUserById);

// Create user (admin only)
router.post('/', requireAdmin, createUserValidation, UsersController.createUser);

// Update user (owner or admin)
router.put('/:userId', requireOwnershipOrAdmin('userId'), updateUserValidation, UsersController.updateUser);

// Toggle user status (admin only)
router.patch('/:userId/status', requireAdmin, toggleStatusValidation, UsersController.toggleUserStatus);

// Unlock user account (admin only)
router.patch('/:userId/unlock', requireAdmin, userIdValidation, UsersController.unlockUser);

module.exports = router;
// src/controllers/users.controller.js
const { User } = require('../models');
const { ResponseHelper, asyncHandler } = require('../utils/helpers');
const { body, validationResult, param } = require('express-validator');
const { Op } = require('sequelize');
const logger = require('../utils/logger');

class UsersController {
  /**
   * Get all users with filtering and pagination
   */
  getUsers = asyncHandler(async (req, res) => {
    const {
      page = 1,
      limit = 10,
      search = '',
      role = '',
      authType = '',
      isActive = '',
      sortBy = 'createdAt',
      sortOrder = 'DESC'
    } = req.query;

    const offset = (parseInt(page) - 1) * parseInt(limit);
    const whereClause = {};

    // Apply filters
    if (search) {
      whereClause[Op.or] = [
        { username: { [Op.like]: `%${search}%` } },
        { email: { [Op.like]: `%${search}%` } },
        { companyName: { [Op.like]: `%${search}%` } },
        { contactPerson: { [Op.like]: `%${search}%` } }
      ];
    }

    if (role) whereClause.role = role;
    if (authType) whereClause.authType = authType;
    if (isActive !== '') whereClause.isActive = isActive === 'true';

    const { count, rows } = await User.findAndCountAll({
      where: whereClause,
      attributes: { exclude: ['passwordHash'] },
      limit: parseInt(limit),
      offset,
      order: [[sortBy, sortOrder.toUpperCase()]],
    });

    const users = rows.map(user => ({
      ...user.toJSON(),
      isApproval: user.isApproval(),
      isAccountLocked: user.isAccountLocked(),
    }));

    return ResponseHelper.success(res, {
      users,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: count,
        pages: Math.ceil(count / parseInt(limit))
      }
    }, 'Users retrieved successfully');
  });

  /**
   * Get user by ID
   */
  getUserById = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { userId } = req.params;
    
    const user = await User.findOne({
      where: { id: userId, isActive: true },
      attributes: { exclude: ['passwordHash'] }
    });

    if (!user) {
      return ResponseHelper.notFound(res, 'User not found');
    }

    const userData = {
      ...user.toJSON(),
      isApproval: user.isApproval(),
      isAccountLocked: user.isAccountLocked(),
    };

    return ResponseHelper.success(res, userData, 'User retrieved successfully');
  });

  /**
   * Create new user (admin only)
   */
  createUser = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const userData = req.body;

    // Check if user already exists
    const existingUser = await User.findOne({
      where: {
        [Op.or]: [
          { email: userData.email },
          { username: userData.username }
        ]
      }
    });

    if (existingUser) {
      return ResponseHelper.error(res, 'User with this email or username already exists', 409);
    }

    const user = await User.create(userData);

    const responseUser = {
      ...user.toJSON(),
      isApproval: user.isApproval(),
    };
    delete responseUser.passwordHash;

    logger.info(`User created: ${user.username} by ${req.user.username}`);

    return ResponseHelper.success(res, responseUser, 'User created successfully', 201);
  });

  /**
   * Update user
   */
  updateUser = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { userId } = req.params;
    const updateData = req.body;

    const user = await User.findByPk(userId);
    if (!user) {
      return ResponseHelper.notFound(res, 'User not found');
    }

    // Check if email/username conflicts with other users
    if (updateData.email || updateData.username) {
      const whereClause = {
        id: { [Op.ne]: userId }
      };

      if (updateData.email) whereClause.email = updateData.email;
      if (updateData.username) whereClause.username = updateData.username;

      const conflictUser = await User.findOne({ where: whereClause });
      if (conflictUser) {
        return ResponseHelper.error(res, 'Email or username already exists', 409);
      }
    }

    await user.update(updateData);

    const responseUser = {
      ...user.toJSON(),
      isApproval: user.isApproval(),
    };
    delete responseUser.passwordHash;

    logger.info(`User updated: ${user.username} by ${req.user.username}`);

    return ResponseHelper.success(res, responseUser, 'User updated successfully');
  });

  /**
   * Activate/Deactivate user
   */
  toggleUserStatus = asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const { isActive } = req.body;

    const user = await User.findByPk(userId);
    if (!user) {
      return ResponseHelper.notFound(res, 'User not found');
    }

    await user.update({ isActive });

    logger.info(`User ${isActive ? 'activated' : 'deactivated'}: ${user.username} by ${req.user.username}`);

    return ResponseHelper.success(res, { 
      id: user.id, 
      isActive: user.isActive 
    }, `User ${isActive ? 'activated' : 'deactivated'} successfully`);
  });

  /**
   * Reset user login attempts (unlock account)
   */
  unlockUser = asyncHandler(async (req, res) => {
    const { userId } = req.params;

    const user = await User.findByPk(userId);
    if (!user) {
      return ResponseHelper.notFound(res, 'User not found');
    }

    await user.update({
      loginAttempts: 0,
      lockedUntil: null
    });

    logger.info(`User unlocked: ${user.username} by ${req.user.username}`);

    return ResponseHelper.success(res, null, 'User unlocked successfully');
  });

  /**
   * Get user statistics (admin only)
   */
  getUserStats = asyncHandler(async (req, res) => {
    const stats = await User.findAll({
      attributes: [
        'role',
        'authType',
        'isActive',
        [User.sequelize.fn('COUNT', '*'), 'count']
      ],
      group: ['role', 'authType', 'isActive'],
      raw: true
    });

    const totalUsers = await User.count();
    const activeUsers = await User.count({ where: { isActive: true } });
    const lockedUsers = await User.count({ 
      where: { 
        lockedUntil: { [Op.gt]: new Date() } 
      } 
    });

    return ResponseHelper.success(res, {
      totalUsers,
      activeUsers,
      lockedUsers,
      breakdown: stats
    }, 'User statistics retrieved');
  });
}

// Validation rules
const userIdValidation = [
  param('userId').isInt().withMessage('Valid user ID is required'),
];

const createUserValidation = [
  body('username').isLength({ min: 3, max: 100 }).withMessage('Username must be 3-100 characters'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('role').isIn(['admin', 'manager', 'approver', 'user']).withMessage('Valid role is required'),
  body('authType').optional().isIn(['local', 'ad']).withMessage('Valid auth type is required'),
  body('phoneNumber').optional().isMobilePhone().withMessage('Valid phone number is required'),
  body('companyName').optional().isLength({ max: 255 }).withMessage('Company name too long'),
  body('contactPerson').optional().isLength({ max: 255 }).withMessage('Contact person name too long'),
  body('vendorCode').optional().isLength({ max: 50 }).withMessage('Vendor code too long'),
];

const updateUserValidation = [
  ...userIdValidation,
  body('email').optional().isEmail().withMessage('Valid email is required'),
  body('role').optional().isIn(['admin', 'manager', 'approver', 'user']).withMessage('Valid role is required'),
  body('phoneNumber').optional().isMobilePhone().withMessage('Valid phone number is required'),
  body('companyName').optional().isLength({ max: 255 }).withMessage('Company name too long'),
  body('contactPerson').optional().isLength({ max: 255 }).withMessage('Contact person name too long'),
  body('vendorCode').optional().isLength({ max: 50 }).withMessage('Vendor code too long'),
];

const toggleStatusValidation = [
  ...userIdValidation,
  body('isActive').isBoolean().withMessage('isActive must be true or false'),
];

module.exports = {
  UsersController: new UsersController(),
  userIdValidation,
  createUserValidation,
  updateUserValidation,
  toggleStatusValidation,
};
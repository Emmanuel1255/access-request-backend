// src/services/ad.service.js
const ldap = require('ldapjs');
const logger = require('../utils/logger');
const { User } = require('../models');
const { Op } = require('sequelize');
const config = require('../config/environment');

class ADService {
  constructor() {
    this.config = {
      url: config.ad.url,
      baseDN: config.ad.baseDN,
      domain: config.ad.domain,
      serviceUsername: config.ad.serviceUsername,
      servicePassword: config.ad.servicePassword,
      timeout: 5000,
      connectTimeout: 5000,
      reconnect: true
    };
  }

  isConfigured() {
    return !!(this.config.url && this.config.baseDN && this.config.domain);
  }

  /**
   * MODIFIED: Check local user exists BEFORE AD authentication
   * This ensures only pre-registered users can login via AD
   */
  async authenticateUser(username, password) {
    if (!this.isConfigured()) {
      logger.error('AD authentication attempted but AD not configured');
      return { success: false, error: 'AD not configured' };
    }

    if (!username || !password) {
      return { success: false, error: 'Username and password are required' };
    }

    // STEP 1: Check if user exists in local database FIRST
    const localUserResult = await this.checkLocalUser(username);
    if (!localUserResult.success) {
      return localUserResult;
    }

    // STEP 2: If local user exists, proceed with AD authentication
    const usernameFormats = this.generateUsernameFormats(username);

    for (const userDN of usernameFormats) {
      logger.info(`Attempting AD authentication with format: ${userDN}`);
      
      try {
        const result = await this.testBind(userDN, password);
        if (result.success) {
          logger.info(`AD authentication successful for ${username} using format: ${userDN}`);
          return { 
            success: true, 
            username: userDN,
            authenticatedAs: userDN,
            localUser: localUserResult.user
          };
        } else {
          logger.warn(`AD authentication failed for format ${userDN}: ${result.error}`);
        }
      } catch (error) {
        logger.error(`AD authentication exception for ${userDN}:`, error.message);
      }
    }

    logger.warn(`All AD authentication attempts failed for ${username}`);
    return { success: false, error: 'Invalid AD credentials' };
  }

  /**
   * NEW METHOD: Check if user exists in local database
   * Users must be pre-registered to login via AD
   */
  async checkLocalUser(username) {
    try {
      logger.info(`Checking local user existence for: ${username}`);
      
      // Extract username if email format
      let searchUsername = username;
      if (username.includes('@')) {
        searchUsername = username.split('@')[0];
      }
      
      // Search local database for user
      const user = await User.findOne({
        where: {
          [Op.or]: [
            { username: searchUsername },
            { username: username },
            { email: username },
            { adUsername: searchUsername },
            { adUsername: username }
          ],
          authType: 'ad',
          isActive: true
        }
      });

      if (!user) {
        logger.warn(`User not found in local database: ${username}`);
        return { 
          success: false, 
          error: 'User not registered in system. Please contact administrator.' 
        };
      }

      logger.info(`Local user found: ${user.username}`);
      return { 
        success: true, 
        user: user 
      };

    } catch (error) {
      logger.error('Error checking local user:', error);
      return { 
        success: false, 
        error: `Database query failed: ${error.message}` 
      };
    }
  }

  /**
   * Generate username formats for AD authentication
   * Supports both UPN and SAM account formats as requested
   */
  generateUsernameFormats(username) {
    const formats = [];
    
    if (username.includes('@')) {
      // UPN format provided
      formats.push(username);
      const samAccount = username.split('@')[0];
      formats.push(samAccount);
      formats.push(`${this.config.domain}\\${samAccount}`);
      formats.push(`africell\\${samAccount}`);
    } else {
      // Start with UPN format
      formats.push(`${username}@${this.config.domain}`);
      formats.push(`${username}@africell.sl`);
      
      // SAM account formats
      formats.push(`${this.config.domain}\\${username}`);
      formats.push(`africell\\${username}`);
      formats.push(`AFRICELL\\${username}`);
      
      // Just username
      formats.push(username);
    }

    // Remove duplicates while preserving order
    return [...new Set(formats)];
  }

  /**
   * Test LDAP bind with credentials
   */
  async testBind(username, password) {
    return new Promise((resolve) => {
      const client = ldap.createClient({
        url: this.config.url,
        timeout: this.config.timeout,
        connectTimeout: this.config.connectTimeout,
        reconnect: this.config.reconnect
      });

      client.on('error', (err) => {
        logger.error('LDAP client error:', err.message);
        resolve({ success: false, error: err.message });
      });

      client.bind(username, password, (err) => {
        if (err) {
          client.unbind();
          resolve({ success: false, error: err.message });
          return;
        }

        // Simple search to verify connection
        const searchOptions = {
          scope: 'base',
          filter: '(objectClass=*)',
          attributes: ['dn']
        };

        client.search('', searchOptions, (searchErr, searchRes) => {
          if (searchErr) {
            client.unbind();
            resolve({ success: false, error: searchErr.message });
            return;
          }

          let searchCompleted = false;
          
          searchRes.on('searchEntry', () => {
            if (!searchCompleted) {
              searchCompleted = true;
              client.unbind();
              resolve({ success: true });
            }
          });

          searchRes.on('error', (searchError) => {
            if (!searchCompleted) {
              searchCompleted = true;
              client.unbind();
              resolve({ success: false, error: searchError.message });
            }
          });

          searchRes.on('end', () => {
            if (!searchCompleted) {
              searchCompleted = true;
              client.unbind();
              resolve({ success: true });
            }
          });
        });
      });
    });
  }

  /**
   * Test AD connection with service account
   */
  async testConnection() {
    if (!this.config.serviceUsername || !this.config.servicePassword) {
      return { success: false, error: 'Service account not configured' };
    }

    return this.testBind(this.config.serviceUsername, this.config.servicePassword);
  }

  /**
   * Validate domain for email addresses
   */
  async validateDomain(email) {
    const domain = email.split('@')[1];
    return domain && domain.toLowerCase() === this.config.domain.toLowerCase();
  }
}

module.exports = new ADService();
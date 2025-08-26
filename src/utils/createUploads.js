// src/utils/createUploads.js
const fs = require('fs');
const path = require('path');
const logger = require('./logger');

const uploadDirs = [
  'uploads',
  'uploads/avatars',
  'uploads/signatures', 
  'uploads/attachments',
  'logs',
];

function createUploadDirectories() {
  uploadDirs.forEach(dir => {
    const dirPath = path.join(process.cwd(), dir);
    
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
      logger.info(`Created directory: ${dirPath}`);
      
      // Create .gitkeep file to preserve directory in git
      const gitkeepPath = path.join(dirPath, '.gitkeep');
      if (!fs.existsSync(gitkeepPath)) {
        fs.writeFileSync(gitkeepPath, '');
      }
    }
  });
}

if (require.main === module) {
  createUploadDirectories();
}

module.exports = createUploadDirectories;
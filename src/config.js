/**
 * 配置文件
 */

const path = require('path');

const config = {
  // 服务器配置
  port: process.env.PORT || 3000,
  host: process.env.HOST || 'localhost',
  nodeEnv: process.env.NODE_ENV || 'development',

  // 文件上传配置
  upload: {
    maxFileSize: parseInt(process.env.MAX_FILE_SIZE) || 50 * 1024 * 1024, // 50MB
    maxFiles: parseInt(process.env.MAX_FILES) || 100,
    allowedExtensions: ['.eml'],
    uploadDir: path.join(__dirname, '../uploads'),
    outputDir: path.join(__dirname, '../output'),
    tempDir: path.join(__dirname, '../temp')
  },

  // 临时文件配置
  cleanup: {
    tempFileTTL: parseInt(process.env.TEMP_FILE_TTL) || 60 * 60 * 1000, // 1小时
    enableCleanup: process.env.ENABLE_FILE_CLEANUP !== 'false'
  },

  // Puppeteer配置
  puppeteer: {
    headless: 'new',
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/google/chrome/google-chrome',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--no-first-run',
      '--no-zygote',
      '--single-process',
      '--disable-gpu',
      '--disable-extensions',
      '--disable-default-apps',
      '--disable-translate',
      '--disable-device-discovery-notifications',
      '--disable-software-rasterizer'
    ]
  },

  // PDF配置
  pdf: {
    format: 'A4',
    printBackground: true,
    margin: {
      top: '20mm',
      right: '15mm',
      bottom: '20mm',
      left: '15mm'
    }
  },

  // 日志配置
  logging: {
    level: process.env.LOG_LEVEL || 'info'
  },

  // 功能开关
  features: {
    progressTracking: process.env.ENABLE_PROGRESS_TRACKING !== 'false',
    fileValidation: true,
    errorHandling: true
  }
};

module.exports = config;
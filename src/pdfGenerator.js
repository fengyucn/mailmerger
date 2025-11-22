const puppeteer = require('puppeteer');
const PDFMerger = require('pdf-merger-js');
const fs = require('fs-extra');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { escapeHtml, formatFileSize } = require('./utils');

class PDFGenerator {
  constructor() {
    this.browser = null;
    this.tempDir = path.join(__dirname, '../temp');
    this.concurrency = 3; // 并发处理数量
    this.ensureTempDir();
  }

  /**
   * 确保临时目录存在
   */
  async ensureTempDir() {
    await fs.ensureDir(this.tempDir);
  }

  /**
   * 获取或创建浏览器实例（复用）
   */
  async getBrowser() {
    if (!this.browser || !this.browser.isConnected()) {
      const launchOptions = {
        headless: 'new',
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu',
          '--disable-extensions',
          '--disable-background-timer-throttling',
          '--disable-backgrounding-occluded-windows',
          '--disable-renderer-backgrounding'
        ]
      };

      // 尝试使用本地 Chrome/Chromium
      const possibleChromePaths = [
        '/home/admin/.cache/puppeteer/chrome/linux-132.0.6834.110/chrome-linux64/chrome',
        '/home/admin/.cache/puppeteer/chrome/linux-131.0.6778.204/chrome-linux64/chrome',
        '/usr/bin/google-chrome',
        '/usr/bin/chromium-browser',
        '/usr/bin/chromium',
        '/usr/bin/google-chrome-stable',
        '/snap/bin/chromium'
      ];

      for (const chromePath of possibleChromePaths) {
        try {
          if (require('fs').existsSync(chromePath)) {
            launchOptions.executablePath = chromePath;
            console.log(`使用系统Chrome: ${chromePath}`);
            break;
          }
        } catch (e) {
          // 继续尝试下一个路径
        }
      }

      try {
        this.browser = await puppeteer.launch(launchOptions);
      } catch (error) {
        console.error('启动Chrome失败，尝试使用Puppeteer默认Chromium:', error.message);
        // 如果系统Chrome失败，使用默认的
        this.browser = await puppeteer.launch({
          headless: 'new',
          args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-gpu'
          ]
        });
      }
    }
    return this.browser;
  }

  /**
   * 将HTML转换为PDF
   * @param {string} html - HTML内容
   * @param {Object} options - PDF选项
   * @returns {Promise<string>} PDF文件路径
   */
  async htmlToPDF(html, options = {}) {
    let page = null;

    try {
      const browser = await this.getBrowser();
      page = await browser.newPage();

      page.setDefaultTimeout(30000);
      await page.setContent(html, { waitUntil: 'networkidle0', timeout: 30000 });

      const pdfOptions = {
        format: 'A4',
        printBackground: true,
        margin: { top: '20mm', right: '15mm', bottom: '20mm', left: '15mm' },
        ...options
      };

      const tempPdfPath = path.join(this.tempDir, `${uuidv4()}.pdf`);
      await page.pdf({ path: tempPdfPath, timeout: 60000, ...pdfOptions });

      return tempPdfPath;
    } catch (error) {
      console.error('HTML转PDF失败:', error);
      throw new Error(`HTML转PDF失败: ${error.message}`);
    } finally {
      if (page) {
        try {
          await page.close();
        } catch (e) {
          console.warn('关闭页面失败:', e.message);
        }
      }
    }
  }

  /**
   * 将邮件数组转换为合并的PDF（并行处理）
   * @param {Object[]} emails - 邮件对象数组
   * @param {string} outputPath - 输出PDF文件路径
   * @param {Function} progressCallback - 进度回调函数
   * @returns {Promise<string>} 输出文件路径
   */
  async emailsToPDF(emails, outputPath, progressCallback = null) {
    if (!emails || emails.length === 0) {
      throw new Error('没有邮件可以转换');
    }

    try {
      const tempPdfPaths = [];
      const totalEmails = emails.length;

      // 并行批量处理邮件
      for (let i = 0; i < emails.length; i += this.concurrency) {
        const batch = emails.slice(i, Math.min(i + this.concurrency, emails.length));
        
        // 并行处理当前批次
        const batchPdfs = await Promise.all(
          batch.map(async (email, batchIdx) => {
            const emailIndex = i + batchIdx;
            const html = this.generateCombinedEmailHTML(email, emailIndex + 1, totalEmails);
            const pdfPath = await this.htmlToPDF(html, {});
            console.log(`已生成第 ${emailIndex + 1} 封邮件的PDF`);
            return pdfPath;
          })
        );

        tempPdfPaths.push(...batchPdfs);

        // 更新进度
        if (progressCallback) {
          const processed = Math.min(i + this.concurrency, totalEmails);
          progressCallback(processed, totalEmails, `已处理 ${processed}/${totalEmails} 封邮件`);
        }
      }

      // 合并所有PDF
      if (progressCallback) {
        progressCallback(totalEmails, totalEmails, '正在合并PDF文件...');
      }

      const mergedPath = await this.mergePDFs(tempPdfPaths, outputPath);

      // 清理临时文件
      await this.cleanupTempFiles(tempPdfPaths);

      if (progressCallback) {
        progressCallback(totalEmails, totalEmails, 'PDF转换完成！');
      }

      return mergedPath;

    } catch (error) {
      console.error('邮件转PDF失败:', error);
      throw new Error(`邮件转PDF失败: ${error.message}`);
    }
  }

  /**
   * 合并多个PDF文件
   * @param {string[]} pdfPaths - PDF文件路径数组
   * @param {string} outputPath - 输出文件路径
   * @returns {Promise<string>} 合并后的PDF路径
   */
  async mergePDFs(pdfPaths, outputPath) {
    if (pdfPaths.length === 0) {
      throw new Error('没有PDF文件可以合并');
    }

    try {
      const merger = new PDFMerger();

      // 添加所有PDF文件
      for (const pdfPath of pdfPaths) {
        if (await fs.pathExists(pdfPath)) {
          await merger.add(pdfPath);
        } else {
          console.warn(`PDF文件不存在: ${pdfPath}`);
        }
      }

      // 确保输出目录存在
      const outputDir = path.dirname(outputPath);
      await fs.ensureDir(outputDir);

      // 保存合并后的PDF
      await merger.save(outputPath);

      console.log(`PDF合并完成: ${outputPath}`);
      return outputPath;

    } catch (error) {
      console.error('PDF合并失败:', error);
      throw new Error(`PDF合并失败: ${error.message}`);
    }
  }

  /**
   * 生成组合邮件HTML（包含分页符）
   * @param {Object} email - 邮件对象
   * @param {number} currentIndex - 当前邮件索引
   * @param {number} totalCount - 总邮件数
   * @returns {string} HTML内容
   */
  generateCombinedEmailHTML(email, currentIndex, totalCount) {
    const subject = email.subject || '无主题';
    const from = email.from || '未知发件人';
    const to = email.to || '未知收件人';
    const cc = email.cc || '';
    const date = email.date || '未知日期';
    const html = email.html || email.text || '无内容';
    const attachments = email.attachments || [];

    const attachmentInfo = attachments.length > 0 ?
      `<div style="border-top: 1px solid #ccc; padding-top: 10px; margin-top: 20px;">
        <h4>附件 (${attachments.length}个):</h4>
        <ul>
          ${attachments.map(att => `<li>${att.filename || '未知文件'} (${this.formatFileSize(att.size || 0)})</li>`).join('')}
        </ul>
      </div>` : '';

    // 如果不是最后一封邮件，添加分页样式
    const pageBreakStyle = currentIndex < totalCount ?
      '<div style="page-break-after: always;"></div>' : '';

    return `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${this.escapeHtml(subject)}</title>
    <style>
        body {
            font-family: 'Microsoft YaHei', 'PingFang SC', Arial, sans-serif;
            line-height: 1.6;
            margin: 0;
            padding: 15px;
            background: #f8f9fa;
        }
        .email-container {
            max-width: 750px;
            margin: 0 auto;
            background: white;
            border: 1px solid #e1e5e9;
            border-radius: 6px;
            box-shadow: 0 1px 3px rgba(0,0,0,0.1);
            margin-bottom: 20px;
            overflow: hidden;
        }
        .email-header {
            background: linear-gradient(135deg, #2c3e50 0%, #34495e 100%);
            color: white;
            padding: 18px 20px;
        }
        .email-header h1 {
            margin: 0 0 12px 0;
            font-size: 20px;
            font-weight: 600;
            word-wrap: break-word;
            line-height: 1.3;
        }
        .email-meta {
            font-size: 13px;
            opacity: 0.95;
        }
        .email-meta-row {
            display: flex;
            margin-bottom: 4px;
        }
        .email-meta-label {
            font-weight: 600;
            min-width: 65px;
            margin-right: 10px;
        }
        .email-meta-value {
            flex: 1;
            word-wrap: break-word;
        }
        .email-body {
            padding: 25px;
            font-size: 14px;
            line-height: 1.7;
            color: #374151;
        }
        .email-body p {
            margin-bottom: 12px;
        }
        .email-body img {
            max-width: 100%;
            height: auto;
            border-radius: 4px;
            margin: 10px 0;
        }
        .attachment-section {
            border-top: 1px solid #e5e7eb;
            padding: 15px 25px;
            background: #f9fafb;
        }
        .attachment-section h4 {
            margin: 0 0 10px 0;
            color: #4b5563;
            font-size: 14px;
        }
        .attachment-section ul {
            margin: 0;
            padding-left: 20px;
        }
        .attachment-section li {
            margin-bottom: 3px;
            font-size: 13px;
            color: #6b7280;
        }
        .email-index {
            position: absolute;
            top: 10px;
            right: 10px;
            background: rgba(52, 152, 219, 0.9);
            color: white;
            padding: 4px 8px;
            border-radius: 12px;
            font-size: 12px;
            font-weight: 600;
        }
    </style>
</head>
<body>
    <div class="email-container">
        <div class="email-header" style="position: relative;">
            <div class="email-index">${currentIndex}/${totalCount}</div>
            <h1>${this.escapeHtml(subject)}</h1>
            <div class="email-meta">
                <div class="email-meta-row">
                    <span class="email-meta-label">发件人:</span>
                    <span class="email-meta-value">${this.escapeHtml(from)}</span>
                </div>
                <div class="email-meta-row">
                    <span class="email-meta-label">收件人:</span>
                    <span class="email-meta-value">${this.escapeHtml(to)}</span>
                </div>
                ${cc ? `
                <div class="email-meta-row">
                    <span class="email-meta-label">抄送人:</span>
                    <span class="email-meta-value">${this.escapeHtml(cc)}</span>
                </div>` : ''}
                <div class="email-meta-row">
                    <span class="email-meta-label">日期:</span>
                    <span class="email-meta-value">${date}</span>
                </div>
            </div>
        </div>
        <div class="email-body">
            ${html}
        </div>
        ${attachmentInfo ? `<div class="attachment-section">${attachmentInfo}</div>` : ''}
    </div>
    ${pageBreakStyle}
</body>
</html>`;
  }

  /**
   * 转义HTML特殊字符
   * @param {string} text - 原始文本
   * @returns {string} 转义后的文本
   */
  escapeHtml(text) {
    const map = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    };
    return String(text).replace(/[&<>"']/g, char => map[char]);
  }

  /**
   * 格式化文件大小
   * @param {number} bytes - 字节数
   * @returns {string} 格式化后的大小
   */
  formatFileSize(bytes) {
    if (!bytes) return '未知大小';
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i];
  }

  /**
   * 清理临时文件
   * @param {string[]} filePaths - 文件路径数组
   */
  async cleanupTempFiles(filePaths) {
    for (const filePath of filePaths) {
      try {
        if (await fs.pathExists(filePath)) {
          await fs.remove(filePath);
          console.log(`已清理临时文件: ${path.basename(filePath)}`);
        }
      } catch (error) {
        console.warn(`清理临时文件失败: ${filePath}`, error.message);
      }
    }
  }
}

module.exports = PDFGenerator;
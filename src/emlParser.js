const simpleParser = require('mailparser').simpleParser;
const fs = require('fs-extra');
const path = require('path');

class EMLParser {
  constructor() {
    this.emails = [];
  }

  /**
   * 解析单个EML文件
   * @param {string} filePath - EML文件路径
   * @returns {Promise<Object>} 解析后的邮件对象
   */
  async parseEMLFile(filePath) {
    try {
      const emlContent = await fs.readFile(filePath, 'utf-8');
      const parsed = await simpleParser(emlContent);

      const email = {
        filePath: filePath,
        subject: parsed.subject || '无主题',
        from: parsed.from?.text || parsed.from || '未知发件人',
        to: parsed.to?.text || parsed.to || '未知收件人',
        cc: parsed.cc?.text || parsed.cc || '',
        date: parsed.date ? new Date(parsed.date).toLocaleString('zh-CN') : '未知日期',
        html: parsed.html || this.textToHtml(parsed.text || '无内容'),
        text: parsed.text || '无内容',
        attachments: parsed.attachments || []
      };

      this.emails.push(email);
      return email;
    } catch (error) {
      console.error(`解析EML文件失败: ${filePath}`, error);
      throw new Error(`解析文件 ${path.basename(filePath)} 失败: ${error.message}`);
    }
  }

  /**
   * 解析多个EML文件
   * @param {string[]} filePaths - EML文件路径数组
   * @returns {Promise<Object[]>} 解析后的邮件对象数组
   */
  async parseMultipleEMLFiles(filePaths) {
    this.emails = [];
    const results = [];

    for (const filePath of filePaths) {
      try {
        const email = await this.parseEMLFile(filePath);
        results.push(email);
      } catch (error) {
        console.error(`跳过文件: ${filePath}`, error.message);
        // 继续处理其他文件
      }
    }

    return results;
  }

  /**
   * 将纯文本转换为HTML格式
   * @param {string} text - 纯文本内容
   * @returns {string} HTML格式的文本
   */
  textToHtml(text) {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '<br>')
      .replace(/  /g, ' &nbsp;');
  }

  /**
   * 生成邮件的HTML格式
   * @param {Object} email - 邮件对象
   * @returns {string} HTML格式的邮件
   */
  generateEmailHTML(email) {
    const { subject, from, to, date, html, attachments } = email;

    const attachmentInfo = attachments.length > 0 ?
      `<div style="border-top: 1px solid #ccc; padding-top: 10px; margin-top: 20px;">
        <h4>附件 (${attachments.length}个):</h4>
        <ul>
          ${attachments.map(att => `<li>${att.filename} (${this.formatFileSize(att.size)})</li>`).join('')}
        </ul>
      </div>` : '';

    return `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
        body {
            font-family: 'Microsoft YaHei', Arial, sans-serif;
            line-height: 1.6;
            margin: 0;
            padding: 20px;
            background: #f9f9f9;
        }
        .email-container {
            max-width: 800px;
            margin: 0 auto;
            background: white;
            border: 1px solid #ddd;
            border-radius: 8px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
            margin-bottom: 30px;
            overflow: hidden;
        }
        .email-header {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 20px;
        }
        .email-header h1 {
            margin: 0 0 15px 0;
            font-size: 24px;
            word-wrap: break-word;
        }
        .email-meta {
            display: grid;
            grid-template-columns: auto 1fr;
            gap: 8px 15px;
            font-size: 14px;
            opacity: 0.9;
        }
        .email-meta-label {
            font-weight: bold;
        }
        .email-body {
            padding: 30px;
            font-size: 14px;
            line-height: 1.8;
            color: #333;
        }
        .email-body img {
            max-width: 100%;
            height: auto;
        }
        .page-break {
            page-break-after: always;
        }
    </style>
</head>
<body>
    <div class="email-container">
        <div class="email-header">
            <h1>${this.escapeHtml(subject)}</h1>
            <div class="email-meta">
                <span class="email-meta-label">发件人:</span>
                <span>${this.escapeHtml(from)}</span>
                <span class="email-meta-label">收件人:</span>
                <span>${this.escapeHtml(to)}</span>
                <span class="email-meta-label">日期:</span>
                <span>${date}</span>
            </div>
        </div>
        <div class="email-body">
            ${html}
            ${attachmentInfo}
        </div>
    </div>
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
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i];
  }

  /**
   * 获取已解析的邮件列表
   * @returns {Object[]} 邮件对象数组
   */
  getEmails() {
    return this.emails;
  }

  /**
   * 清空已解析的邮件
   */
  clearEmails() {
    this.emails = [];
  }
}

module.exports = EMLParser;
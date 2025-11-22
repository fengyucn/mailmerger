const fs = require('fs-extra');
const path = require('path');
const simpleParser = require('mailparser').simpleParser;

async function debugEmailStructure() {
  try {
    const testFile = path.join(__dirname, 'test/sample.eml');

    if (!await fs.pathExists(testFile)) {
      console.log('测试文件不存在，请先创建测试文件');
      return;
    }

    console.log('正在解析EML文件...');
    const emlContent = await fs.readFile(testFile, 'utf-8');
    const parsed = await simpleParser(emlContent);

    console.log('\n=== 邮件数据结构 ===');
    console.log('subject:', typeof parsed.subject, parsed.subject);
    console.log('from:', typeof parsed.from, parsed.from);
    console.log('to:', typeof parsed.to, parsed.to);
    console.log('date:', typeof parsed.date, parsed.date);
    console.log('html:', typeof parsed.html, parsed.html ? 'exists' : 'missing');
    console.log('text:', typeof parsed.text, parsed.text ? 'exists' : 'missing');
    console.log('attachments:', typeof parsed.attachments, Array.isArray(parsed.attachments) ? parsed.attachments.length : 'not array');

    if (parsed.attachments && parsed.attachments.length > 0) {
      console.log('\n第一个附件:', parsed.attachments[0]);
    }

    console.log('\n=== 完整邮件对象 ===');
    console.log(JSON.stringify(parsed, null, 2));

  } catch (error) {
    console.error('调试失败:', error);
  }
}

debugEmailStructure();
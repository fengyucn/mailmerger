const simpleParser = require('mailparser').simpleParser;
const fs = require('fs-extra');
const path = require('path');
const PDFGenerator = require('./src/pdfGenerator');

async function testConversion() {
  try {
    console.log('开始测试EML到PDF转换...');

    // 测试文件
    const testFile = path.join(__dirname, 'test/sample.eml');

    if (!await fs.pathExists(testFile)) {
      console.error('测试文件不存在:', testFile);
      return;
    }

    // 解析EML文件
    console.log('正在解析EML文件...');
    const emlContent = await fs.readFile(testFile, 'utf-8');
    const parsed = await simpleParser(emlContent);

    console.log('解析成功！');
    console.log('主题:', parsed.subject);
    console.log('发件人:', parsed.from?.text || parsed.from);
    console.log('收件人:', parsed.to?.text || parsed.to);
    console.log('日期:', parsed.date);
    console.log('附件数量:', parsed.attachments?.length || 0);

    // 创建邮件对象
    const email = {
      subject: parsed.subject || '无主题',
      from: parsed.from?.text || parsed.from || '未知发件人',
      to: parsed.to?.text || parsed.to || '未知收件人',
      date: parsed.date ? new Date(parsed.date).toLocaleString('zh-CN') : '未知日期',
      html: parsed.html || parsed.text || '无内容',
      attachments: parsed.attachments || []
    };

    console.log('\n开始生成PDF...');

    // 生成PDF
    const pdfGenerator = new PDFGenerator();
    const outputDir = path.join(__dirname, 'test-output');
    await fs.ensureDir(outputDir);

    const outputPath = path.join(outputDir, 'test-conversion.pdf');

    const progressCallback = (current, total, message) => {
      const progress = Math.round((current / total) * 100);
      console.log(`\r进度: ${progress}% - ${message}`);
    };

    const resultPath = await pdfGenerator.emailsToPDF([email], outputPath, progressCallback);

    console.log('\n✅ PDF转换成功！');
    console.log('输出文件:', resultPath);

    // 检查文件
    const stats = await fs.stat(resultPath);
    console.log('文件大小:', (stats.size / 1024 / 1024).toFixed(2), 'MB');

  } catch (error) {
    console.error('❌ 测试失败:', error);
    console.error('错误详情:', error.stack);
  }
}

testConversion();
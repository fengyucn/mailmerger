const puppeteer = require('puppeteer');
const path = require('path');

async function testPDF() {
  try {
    console.log('启动Puppeteer...');
    const browser = await puppeteer.launch({
      headless: 'new',
      executablePath: '/opt/google/chrome/google-chrome',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu'
      ]
    });

    console.log('创建新页面...');
    const page = await browser.newPage();

    const testHTML = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <title>测试页面</title>
      </head>
      <body>
        <h1>测试PDF生成</h1>
        <p>这是一个简单的测试页面。</p>
        <p>当前时间：${new Date().toLocaleString()}</p>
      </body>
      </html>
    `;

    console.log('设置页面内容...');
    await page.setContent(testHTML, { waitUntil: 'load' });

    console.log('生成PDF...');
    const pdfPath = path.join(__dirname, 'debug-test.pdf');
    await page.pdf({
      path: pdfPath,
      format: 'A4',
      printBackground: true
    });

    console.log('关闭浏览器...');
    await page.close();
    await browser.close();

    console.log('✅ PDF生成成功！文件路径：', pdfPath);

  } catch (error) {
    console.error('❌ 错误：', error);
  }
}

testPDF();
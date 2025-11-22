const http = require('http');

async function testAPI() {
  try {
    console.log('开始测试Web API转换功能...');

    // 模拟邮件数据
    const testEmail = {
      subject: '测试邮件 - Test Email',
      from: 'sender@example.com',
      to: 'receiver@example.com',
      date: '2024年11月21日 22:55:00',
      html: '<h1>这是一封测试邮件</h1><p>测试内容</p>',
      attachmentCount: 0,
      attachments: []
    };

    console.log('发送转换请求...');

    const postData = JSON.stringify({
      emails: [testEmail]
    });

    const options = {
      hostname: 'localhost',
      port: 3000,
      path: '/api/generate-pdf',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      }
    };

    const req = http.request(options, (res) => {
      console.log('响应状态:', res.statusCode);
      console.log('响应头:', res.headers);

      let data = '';

      res.on('data', (chunk) => {
        data += chunk;
        const lines = data.split('\n').filter(line => line.trim());

        for (const line of lines) {
          try {
            const parsed = JSON.parse(line);
            console.log('收到数据:', parsed);

            if (parsed.progress === 100 && parsed.downloadUrl) {
              console.log('\n✅ API转换成功！');
              console.log('下载链接:', parsed.downloadUrl);
              console.log('文件名:', parsed.fileName);
              console.log('文件大小:', (parsed.fileSize / 1024 / 1024).toFixed(2), 'MB');
            }
          } catch (e) {
            // 忽略解析错误
          }
        }
      });

      res.on('end', () => {
        if (!data.includes('downloadUrl')) {
          console.log('\n⚠️ 转换完成但没有收到完成信息');
        }
      });
    });

    req.on('error', (error) => {
      console.error('请求错误:', error);
    });

    // 发送请求体
    req.write(postData);
    req.end();


  } catch (error) {
    console.error('❌ API测试失败:', error);
  }
}

testAPI();
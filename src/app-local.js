const express = require('express');
const path = require('path');
const fs = require('fs-extra');
const EMLParser = require('./emlParser');
const PDFGenerator = require('./pdfGenerator');

const app = express();
const PORT = process.env.PORT || 3000;

// 本地工作目录
const OUTPUT_DIR = path.join(__dirname, '../output');
fs.ensureDirSync(OUTPUT_DIR);

// 静态文件和JSON解析
app.use(express.static(path.join(__dirname, '../public')));
app.use(express.json());

// 主页面
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/simple_index.html'));
});

/**
 * 直接处理本地EML文件
 */
app.post('/api/convert', async (req, res) => {
  try {
    const { filePaths } = req.body;
    
    if (!filePaths || filePaths.length === 0) {
      return res.status(400).json({ error: '请提供 EML 文件路径' });
    }

    // 解析EML
    const parser = new EMLParser();
    const emails = await parser.parseMultipleEMLFiles(filePaths);

    // 生成PDF
    const pdfGenerator = new PDFGenerator();
    const outputFileName = `emails-${Date.now()}.pdf`;
    const outputPath = path.join(OUTPUT_DIR, outputFileName);

    // 流式响应进度
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Transfer-Encoding', 'chunked');

    const progressCallback = (current, total, message) => {
      if (res.writable) {
        res.write(JSON.stringify({
          progress: Math.round((current / total) * 100),
          message
        }) + '\n');
      }
    };

    await pdfGenerator.emailsToPDF(emails, outputPath, progressCallback);

    const fileStats = await fs.stat(outputPath);
    res.write(JSON.stringify({
      progress: 100,
      message: 'PDF生成完成！',
      downloadUrl: `/download/${path.basename(outputPath)}`,
      fileName: path.basename(outputPath),
      fileSize: fileStats.size
    }) + '\n');
    res.end();

  } catch (error) {
    console.error('转换失败:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: error.message });
    }
  }
});

/**
 * 下载PDF
 */
app.get('/download/:filename', async (req, res) => {
  try {
    const filePath = path.join(OUTPUT_DIR, req.params.filename);
    
    if (!(await fs.pathExists(filePath))) {
      return res.status(404).send('文件不存在');
    }

    res.download(filePath, req.params.filename, async (err) => {
      if (!err) {
        // 下载完成后延迟删除
        setTimeout(() => fs.remove(filePath).catch(console.warn), 60000);
      }
    });
  } catch (error) {
    res.status(500).send('下载失败');
  }
});

// 启动服务器
app.listen(PORT, () => {
  console.log(`🚀 EML to PDF 转换器启动成功！`);
  console.log(`📱 访问地址: http://localhost:${PORT}`);
});

module.exports = app;

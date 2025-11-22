const express = require('express');
const path = require('path');
const fs = require('fs-extra');
const multer = require('multer');
const EMLParser = require('./emlParser');
const PDFGenerator = require('./pdfGenerator');

const app = express();
const PORT = process.env.PORT || 3000;

// 本地工作目录
const WORK_DIR = path.join(__dirname, '../temp');
const OUTPUT_DIR = path.join(__dirname, '../output');
const UPLOAD_DIR = path.join(__dirname, '../uploads');

// 初始化目录
fs.ensureDirSync(WORK_DIR);
fs.ensureDirSync(OUTPUT_DIR);
fs.ensureDirSync(UPLOAD_DIR);

// 配置multer
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const sessionId = Date.now().toString();
    const sessionDir = path.join(UPLOAD_DIR, sessionId);
    fs.ensureDirSync(sessionDir);
    req.sessionId = sessionId;
    cb(null, sessionDir);
  },
  filename: (req, file, cb) => {
    cb(null, Buffer.from(file.originalname, 'latin1').toString('utf8'));
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024, files: 100 },
  fileFilter: (req, file, cb) => {
    if (file.originalname.toLowerCase().endsWith('.eml')) {
      cb(null, true);
    } else {
      cb(new Error('只支持.eml文件'));
    }
  }
});

// 静态文件和JSON解析
app.use(express.static(path.join(__dirname, '../public')));
app.use(express.json({ limit: '50mb' }));

// 主页面
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/simple_index.html'));
});

/**
 * 上传并解析EML文件
 */
app.post('/api/upload', upload.array('emlFiles', 100), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: '请上传至少一个EML文件' });
    }

    const parser = new EMLParser();
    const filePaths = req.files.map(file => file.path);
    const emails = await parser.parseMultipleEMLFiles(filePaths);

    res.json({
      success: true,
      sessionId: req.sessionId,
      message: `成功上传并解析 ${emails.length} 个EML文件`,
      emails: emails.map(email => ({
        subject: email.subject,
        from: email.from,
        to: email.to,
        cc: email.cc || '',
        date: email.date,
        html: email.html,
        attachmentCount: email.attachments.length,
        attachments: email.attachments.map(att => ({
          filename: att.filename,
          size: att.size
        })),
        fileName: path.basename(email.filePath)
      })),
      totalEmails: emails.length
    });
  } catch (error) {
    console.error('上传处理失败:', error);
    res.status(500).json({ error: `处理失败: ${error.message}` });
  }
});

/**
 * 直接处理EML文件路径（本地模式）
 */
app.post('/api/process', async (req, res) => {
  try {
    const { filePaths } = req.body;
    
    if (!filePaths || filePaths.length === 0) {
      return res.status(400).json({ error: '请提供 EML 文件路径' });
    }

    // 解析EML文件
    const parser = new EMLParser();
    const emails = await parser.parseMultipleEMLFiles(filePaths);

    res.json({
      success: true,
      message: `成功解析 ${emails.length} 个EML文件`,
      emails: emails.map(email => ({
        subject: email.subject,
        from: email.from?.text || email.from || '未知发件人',
        to: email.to?.text || email.to || '未知收件人',
        cc: email.cc?.text || email.cc || '',
        date: email.date ? new Date(email.date).toLocaleString('zh-CN') : '未知日期',
        html: email.html || email.text || '无内容',
        attachmentCount: (email.attachments && Array.isArray(email.attachments)) ? email.attachments.length : 0,
        attachments: email.attachments || [],
        fileName: path.basename(email.filePath),
        size: email.size || 0
      })),
      totalEmails: emails.length
    });

  } catch (error) {
    console.error('上传处理失败:', error);
    res.status(500).json({ error: `处理失败: ${error.message}` });
  }
});

/**
 * 生成PDF
 */
app.post('/api/generate-pdf', async (req, res) => {
  const { sessionId, emails } = req.body;

  // 支持直接使用邮件数据（不依赖sessionId）
  if (!emails || emails.length === 0) {
    return res.status(400).json({ error: '无效的请求参数' });
  }

  try {
    let parsedEmails;

    // 如果有sessionId，从文件解析（兼容旧版本）
    if (sessionId) {
      const sessionDir = path.join(__dirname, '../uploads', sessionId);
      if (!(await fs.pathExists(sessionDir))) {
        return res.status(404).json({ error: '会话不存在或已过期' });
      }

      const parser = new EMLParser();
      const filePaths = [];

      for (const emailData of emails) {
        const filePath = path.join(sessionDir, emailData.fileName);
        if (await fs.pathExists(filePath)) {
          filePaths.push(filePath);
        }
      }

      if (filePaths.length === 0) {
        return res.status(400).json({ error: '没有找到有效的EML文件' });
      }

      parsedEmails = await parser.parseMultipleEMLFiles(filePaths);
    } else {
      // 直接使用提供的邮件数据
      parsedEmails = emails;
    }

    // 生成PDF
    const pdfGenerator = new PDFGenerator();
    const outputDir = path.join(__dirname, '../output');
    await fs.ensureDir(outputDir);

    const outputFileName = `merged-emails-${Date.now()}.pdf`;
    const outputPath = path.join(outputDir, outputFileName);

    // 设置响应头以支持进度报告
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Transfer-Encoding', 'chunked');

    let hasResponded = false;

    const progressCallback = (current, total, message) => {
      if (!hasResponded && res.writable) {
        res.write(JSON.stringify({
          progress: Math.round((current / total) * 100),
          current,
          total,
          message
        }) + '\n');
      }
    };

    // 开始生成PDF
    const finalPath = await pdfGenerator.emailsToPDF(parsedEmails, outputPath, progressCallback);

    // 清理资源 (新版本PDFGenerator不需要手动关闭浏览器)
    // await pdfGenerator.closeBrowser();

    // 获取文件大小
    const fileStats = await fs.stat(finalPath);
    const fileSize = fileStats.size;

    // 发送完成信号
    if (!hasResponded) {
      hasResponded = true;
      res.write(JSON.stringify({
        progress: 100,
        message: 'PDF生成完成！',
        downloadUrl: `/api/download/${path.basename(finalPath)}`,
        fileName: path.basename(finalPath),
        fileSize: fileSize
      }) + '\n');
      res.end();
    }

  } catch (error) {
    console.error('PDF生成失败:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: `PDF生成失败: ${error.message}` });
    }
  }
});

/**
 * 下载PDF文件
 */
app.get('/api/download/:filename', async (req, res) => {
  try {
    const filename = req.params.filename;
    const filePath = path.join(__dirname, '../output', filename);

    if (!(await fs.pathExists(filePath))) {
      return res.status(404).json({ error: '文件不存在' });
    }

    // 获取文件大小
    const stats = await fs.stat(filePath);

    // 设置强制下载的响应头 - 使用更强制的方法
    res.setHeader('Content-Type', 'application/force-download'); // 强制下载类型
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`);
    res.setHeader('Content-Length', stats.size);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Accept-Ranges', 'bytes');
    // 添加额外的强制下载头
    res.setHeader('Content-Transfer-Encoding', 'binary');
    res.setHeader('X-Download-Options', 'noopen');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    // 设置连接超时
    res.setTimeout(60000, () => {
      console.warn(`下载超时: ${filename}`);
      if (!res.headersSent) {
        res.status(408).json({ error: '下载超时' });
      } else {
        res.end();
      }
    });
    res.writeHead(200);

    // 使用更高性能的流传输，启用缓冲
    const fileStream = fs.createReadStream(filePath, {
      highWaterMark: 128 * 1024 // 增加到128KB缓冲区
    });

    // 添加完善的错误和结束处理
    fileStream.on('error', (error) => {
      console.error('文件流错误:', error);
      if (!res.headersSent) {
        res.status(500).json({ error: '文件读取失败' });
      }
    });

    // 监听流结束，立即关闭连接
    fileStream.on('end', () => {
      // 确保响应立即结束，不等待
      if (!res.writableEnded) {
        res.end();
      }
      console.log(`文件传输完成: ${filename}`);
    });

    // 监听管道完成
    fileStream.on('close', () => {
      console.log(`文件流关闭: ${filename}`);
    });

    // 使用pipe并立即结束
    fileStream.pipe(res, { end: false }); // 手动控制结束

    // 监听响应完成
    res.on('finish', () => {
      console.log(`HTTP响应完成: ${filename}`);
    });

    // 设置清理定时器（30分钟后删除文件）
    setTimeout(async () => {
      try {
        await fs.remove(filePath);
        console.log(`已清理下载文件: ${filename}`);
      } catch (error) {
        console.warn(`清理文件失败: ${filename}`, error.message);
      }
    }, 30 * 60 * 1000);

  } catch (error) {
    console.error('下载文件失败:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: '下载失败' });
    }
  }
});

/**
 * 清理会话文件
 */
app.delete('/api/session/:sessionId', async (req, res) => {
  try {
    const sessionId = req.params.sessionId;
    const sessionDir = path.join(__dirname, '../uploads', sessionId);

    if (await fs.pathExists(sessionDir)) {
      await fs.remove(sessionDir);
      res.json({ success: true, message: '会话文件已清理' });
    } else {
      res.json({ success: true, message: '会话不存在' });
    }
  } catch (error) {
    console.error('清理会话失败:', error);
    res.status(500).json({ error: '清理失败' });
  }
});

/**
 * 获取系统信息
 */
app.get('/api/info', async (req, res) => {
  try {
    const pdfGenerator = new PDFGenerator();
    const info = await pdfGenerator.getSystemInfo();

    res.json({
      ...info,
      uploadLimit: '50MB',
      maxFiles: 100,
      supportedFormats: ['.eml']
    });
  } catch (error) {
    console.error('获取系统信息失败:', error);
    res.status(500).json({ error: '获取系统信息失败' });
  }
});

/**
 * 健康检查
 */
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// 错误处理中间件
app.use((error, req, res, next) => {
  console.error('服务器错误:', error);

  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: '文件大小超过限制 (最大50MB)' });
    }
    if (error.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({ error: '文件数量超过限制 (最大100个)' });
    }
  }

  res.status(500).json({ error: '服务器内部错误' });
});

// 定期清理临时文件
async function cleanupTempFiles() {
  try {
    const uploadsDir = path.join(__dirname, '../uploads');
    const outputDir = path.join(__dirname, '../output');
    const tempDir = path.join(__dirname, '../temp');

    for (const dir of [uploadsDir, outputDir, tempDir]) {
      if (await fs.pathExists(dir)) {
        const files = await fs.readdir(dir);
        for (const file of files) {
          const filePath = path.join(dir, file);
          const stats = await fs.stat(filePath);

          // 删除超过1小时的文件
          const oneHourAgo = Date.now() - 60 * 60 * 1000;
          if (stats.isDirectory()) {
            const dirAge = Date.now() - stats.ctimeMs;
            if (dirAge > oneHourAgo) {
              await fs.remove(filePath);
              console.log(`已清理过期目录: ${file}`);
            }
          } else if (stats.isFile()) {
            const fileAge = Date.now() - stats.ctimeMs;
            if (fileAge > oneHourAgo) {
              await fs.remove(filePath);
              console.log(`已清理过期文件: ${file}`);
            }
          }
        }
      }
    }
  } catch (error) {
    console.warn('清理临时文件失败:', error.message);
  }
}

// 每30分钟清理一次临时文件
setInterval(cleanupTempFiles, 30 * 60 * 1000);

// 只在直接运行时启动服务器
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`🚀 EML to PDF 转换器启动成功！`);
    console.log(`📱 访问地址: http://localhost:${PORT}`);
    console.log(`⏰ 启动时间: ${new Date().toLocaleString('zh-CN')}`);
  });

  // 优雅关闭
  process.on('SIGTERM', async () => {
    console.log('收到 SIGTERM 信号，正在关闭服务器...');
    await cleanupTempFiles();
    process.exit(0);
  });

  process.on('SIGINT', async () => {
    console.log('收到 SIGINT 信号，正在关闭服务器...');
    await cleanupTempFiles();
    process.exit(0);
  });
}

module.exports = app;
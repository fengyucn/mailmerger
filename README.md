# EML to PDF 转换器

一个强大的工具，允许选择多个.eml文件并将其合并转换为PDF文档。支持命令行模式和Web界面模式。

## ✨ 功能特点

- 📧 **批量转换**: 支持同时处理多个EML文件
- 🌐 **双模式运行**: 支持Web界面和命令行模式
- 📱 **现代UI**: 美观易用的Web界面
- 🎯 **智能解析**: 自动提取邮件内容、附件信息
- 📄 **高质量PDF**: 生成格式化的PDF文档
- ⚡ **进度跟踪**: 实时显示转换进度
- 🔄 **拖拽支持**: Web界面支持文件拖拽上传
- 🧹 **自动清理**: 自动清理临时文件

## 🚀 快速开始

### 安装依赖

```bash
npm install
```

### Web界面模式（推荐）

```bash
npm start
```

然后访问 http://localhost:3000

### 命令行模式

```bash
# 转换单个文件
npm run start convert email1.eml -o output.pdf

# 转换多个文件
npm run start convert email1.eml email2.eml email3.eml -o merged.pdf

# 启动Web服务器
npm run start serve --port 3000
```

## 📖 使用说明

### Web界面模式

1. 启动服务器：`npm start`
2. 在浏览器中打开 http://localhost:3000
3. 拖拽或点击选择EML文件
4. 点击"开始转换"按钮
5. 等待转换完成后下载PDF

### 命令行模式

```bash
# 基本用法
node src/index.js convert <eml文件...> -o <输出pdf文件>

# 选项
-o, --output <file>    输出PDF文件路径 (默认: merged-emails.pdf)
--no-logo             不显示Logo

# 示例
node src/index.js convert emails/*.eml -o result.pdf

# 启动Web服务器
node src/index.js serve [-p <端口号>]
```

## 🛠️ 技术架构

### 核心依赖

- **mailparser**: 解析EML邮件文件
- **puppeteer**: 将HTML转换为PDF
- **pdf-merger-js**: 合并多个PDF文件
- **express**: Web服务器框架
- **multer**: 文件上传处理

### 项目结构

```
mailmerger/
├── src/
│   ├── index.js          # 主入口文件
│   ├── app.js            # Web服务器应用
│   ├── emlParser.js      # EML文件解析器
│   └── pdfGenerator.js   # PDF生成器
├── public/
│   └── index.html        # Web界面
├── uploads/              # 上传文件临时目录
├── output/               # PDF输出目录
├── temp/                 # 临时文件目录
├── package.json
└── README.md
```

## 📋 API文档

### 上传EML文件

```http
POST /api/upload
Content-Type: multipart/form-data

Body: emlFiles (File[])
```

**响应:**
```json
{
  "success": true,
  "sessionId": "uuid",
  "message": "成功上传并解析 X 个EML文件",
  "emails": [
    {
      "subject": "邮件主题",
      "from": "发件人",
      "to": "收件人",
      "date": "日期",
      "attachmentCount": 2,
      "fileName": "email.eml"
    }
  ],
  "totalEmails": 5
}
```

### 生成PDF

```http
POST /api/generate-pdf
Content-Type: application/json

{
  "sessionId": "uuid",
  "emails": [...]
}
```

**流式响应:**
```
{"progress": 25, "message": "正在处理第 1/4 封邮件"}
{"progress": 50, "message": "正在处理第 2/4 封邮件"}
{"progress": 100, "message": "PDF生成完成！", "downloadUrl": "/api/download/filename.pdf"}
```

### 下载PDF

```http
GET /api/download/:filename
```

## ⚙️ 配置选项

### 环境变量

```bash
PORT=3000                # 服务器端口
NODE_ENV=production      # 运行环境
```

### 文件限制

- 单个文件大小：50MB
- 同时上传文件数：100个
- 文件格式：.eml
- 临时文件保留时间：1小时

## 🔧 开发模式

```bash
# 开发模式运行
npm run dev

# 运行测试
npm test

# 构建可执行文件
npm run build
```

## 📦 构建部署

### 构建可执行文件

```bash
npm run build
```

会在 `dist/` 目录生成以下可执行文件：
- `mailmerger-win.exe` (Windows)
- `mailmerger-linux` (Linux)
- `mailmerger-macos` (macOS)

### Docker部署

```dockerfile
FROM node:18-alpine

WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production

COPY . .
EXPOSE 3000

CMD ["npm", "start"]
```

## 🐛 故障排除

### 常见问题

1. **Puppeteer安装失败**
   ```bash
   # 使用淘宝镜像
   npm config set puppeteer_download_host https://npm.taobao.org/mirrors
   ```

2. **权限问题**
   ```bash
   # Linux/Mac确保权限
   chmod +x src/index.js
   ```

3. **内存不足**
   ```bash
   # 增加Node.js内存限制
   export NODE_OPTIONS="--max-old-space-size=4096"
   ```

### 日志调试

```bash
# 启用详细日志
DEBUG=* npm start
```

## 🤝 贡献指南

1. Fork 本项目
2. 创建特性分支：`git checkout -b feature/new-feature`
3. 提交更改：`git commit -am 'Add new feature'`
4. 推送分支：`git push origin feature/new-feature`
5. 提交Pull Request

## 📄 许可证

本项目采用 MIT 许可证 - 查看 [LICENSE](LICENSE) 文件了解详情。

## 🙏 致谢

- [mailparser](https://github.com/nodemailer/mailparser) - 邮件解析库
- [puppeteer](https://github.com/puppeteer/puppeteer) - 无头浏览器
- [pdf-merger-js](https://github.com/nbesli/pdf-merger-js) - PDF合并库

## 📞 联系我们

如有问题或建议，请：
- 提交 [Issue](https://github.com/yourusername/mailmerger/issues)
- 发送邮件：your-email@example.com

---

**如果这个项目对您有帮助，请给我们一个 ⭐ Star！**
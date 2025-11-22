#!/usr/bin/env node

/**
 * EML to PDF 转换器主入口文件
 * 支持命令行模式和Web服务器模式
 */

const { program } = require('commander');
const path = require('path');
const fs = require('fs-extra');
const chalk = require('chalk'); // 为了更好的控制台输出，可选
const EMLParser = require('./emlParser');
const PDFGenerator = require('./pdfGenerator');

// 如果没有安装chalk，使用简单的console.log
try {
  const chalkModule = require('chalk');
  global.chalk = chalkModule;
} catch (error) {
  global.chalk = {
    green: (text) => text,
    blue: (text) => text,
    yellow: (text) => text,
    red: (text) => text,
    cyan: (text) => text
  };
}

/**
 * 显示Logo
 */
function showLogo() {
  console.log(global.chalk.cyan(`
╔══════════════════════════════════════╗
║         EML to PDF 转换器           ║
║        批量邮件转PDF工具            ║
╚══════════════════════════════════════╝
`));
}

/**
 * 检查输入文件
 */
async function checkInputFiles(files) {
  const validFiles = [];

  for (const file of files) {
    try {
      const filePath = path.resolve(file);
      const exists = await fs.pathExists(filePath);

      if (!exists) {
        console.log(global.chalk.red(`❌ 文件不存在: ${file}`));
        continue;
      }

      const stats = await fs.stat(filePath);
      if (!stats.isFile()) {
        console.log(global.chalk.red(`❌ 不是文件: ${file}`));
        continue;
      }

      if (!filePath.toLowerCase().endsWith('.eml')) {
        console.log(global.chalk.red(`❌ 不是EML文件: ${file}`));
        continue;
      }

      validFiles.push(filePath);
    } catch (error) {
      console.log(global.chalk.red(`❌ 检查文件失败: ${file} - ${error.message}`));
    }
  }

  return validFiles;
}

/**
 * 命令行模式：转换EML文件
 */
async function convertFiles(inputFiles, outputFile, options) {
  try {
    showLogo();

    // 检查输入文件
    const validFiles = await checkInputFiles(inputFiles);

    if (validFiles.length === 0) {
      console.log(global.chalk.red('\n❌ 没有有效的EML文件可以处理'));
      process.exit(1);
    }

    console.log(global.chalk.blue(`\n📁 找到 ${validFiles.length} 个有效的EML文件:`));
    validFiles.forEach((file, index) => {
      console.log(`  ${index + 1}. ${path.basename(file)}`);
    });

    // 解析EML文件
    console.log(global.chalk.blue('\n🔍 正在解析EML文件...'));
    const parser = new EMLParser();
    const emails = await parser.parseMultipleEMLFiles(validFiles);

    if (emails.length === 0) {
      console.log(global.chalk.red('\n❌ 没有成功解析任何邮件'));
      process.exit(1);
    }

    console.log(global.chalk.green(`\n✅ 成功解析 ${emails.length} 封邮件:`));
    emails.forEach((email, index) => {
      console.log(`  ${index + 1}. ${email.subject} - ${email.from}`);
    });

    // 生成PDF
    console.log(global.chalk.blue('\n📄 正在生成PDF文件...'));

    const pdfGenerator = new PDFGenerator();
    const outputPath = path.resolve(outputFile);

    // 进度回调
    const progressCallback = (current, total, message) => {
      const progress = Math.round((current / total) * 100);
      const progressBar = '█'.repeat(Math.floor(progress / 5)) + '░'.repeat(20 - Math.floor(progress / 5));
      process.stdout.write(`\r⏳ ${progress}% [${progressBar}] ${message}`);
    };

    const finalPath = await pdfGenerator.emailsToPDF(emails, outputPath, progressCallback);

    console.log(global.chalk.green(`\n\n🎉 PDF转换完成！`));
    console.log(global.chalk.cyan(`📂 输出文件: ${finalPath}`));
    console.log(global.chalk.yellow(`📊 文件大小: ${(await fs.stat(finalPath)).size / 1024 / 1024} MB`));

    // 清理资源 (新版本PDFGenerator不需要手动关闭浏览器)
    // await pdfGenerator.closeBrowser();

  } catch (error) {
    console.log(global.chalk.red(`\n❌ 转换失败: ${error.message}`));
    console.log(error.stack);
    process.exit(1);
  }
}

/**
 * 启动Web服务器模式
 */
async function startServer(options) {
  try {
    showLogo();

    const app = require('./app');
    const PORT = options.port || 3000;

    console.log(global.chalk.blue('\n🌐 启动Web服务器模式...'));
    
    app.listen(PORT, () => {
      console.log(global.chalk.green(`\n🚀 服务器已启动！`));
      console.log(global.chalk.cyan(`📱 访问地址: http://localhost:${PORT}`));
      console.log(global.chalk.yellow(`💡 使用 Ctrl+C 停止服务器`));
      console.log('');
    });

  } catch (error) {
    console.log(global.chalk.red(`\n❌ 启动服务器失败: ${error.message}`));
    process.exit(1);
  }
}

// 配置命令行参数
program
  .name('eml-to-pdf-converter')
  .description('EML文件转PDF工具 - 支持命令行和Web服务器模式')
  .version('1.0.0');

// 命令行模式
program
  .command('convert')
  .description('命令行模式：转换EML文件为PDF')
  .argument('<files...>', 'EML文件路径（支持多个文件）')
  .option('-o, --output <file>', '输出PDF文件路径', 'merged-emails.pdf')
  .option('--no-logo', '不显示Logo')
  .action(async (files, options) => {
    if (!options.logo) {
      showLogo();
    }
    await convertFiles(files, options.output, options);
  });

// Web服务器模式
program
  .command('serve')
  .description('Web服务器模式：启动HTTP服务')
  .option('-p, --port <number>', '端口号', '3000')
  .option('--no-logo', '不显示Logo')
  .action(async (options) => {
    if (!options.logo) {
      showLogo();
    }
    await startServer(options);
  });

// 默认启动Web服务器模式
if (process.argv.length <= 2) {
  process.argv.push('serve');
}

// 处理未捕获的异常
process.on('unhandledRejection', (reason, promise) => {
  console.error(global.chalk.red('\n❌ 未处理的Promise拒绝:'), reason);
  process.exit(1);
});

process.on('uncaughtException', (error) => {
  console.error(global.chalk.red('\n❌ 未捕获的异常:'), error);
  process.exit(1);
});

// 解析命令行参数
program.parse();

// 导出模块（用于测试）
module.exports = {
  convertFiles,
  startServer,
  EMLParser,
  PDFGenerator
};
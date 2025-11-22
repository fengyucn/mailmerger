#!/bin/bash

# EML to PDF 转换器启动脚本

echo "╔══════════════════════════════════════╗"
echo "║         EML to PDF 转换器           ║"
echo "║        批量邮件转PDF工具            ║"
echo "╚══════════════════════════════════════╝"
echo ""

# 检查Node.js是否安装
if ! command -v node &> /dev/null; then
    echo "❌ 错误: 未找到Node.js，请先安装Node.js"
    exit 1
fi

# 检查Chrome是否安装
if ! command -v google-chrome &> /dev/null && ! [ -f "/opt/google/chrome/google-chrome" ]; then
    echo "⚠️  警告: 未找到Chrome浏览器，可能影响PDF生成功能"
fi

# 检查依赖是否安装
if [ ! -d "node_modules" ]; then
    echo "📦 正在安装依赖..."
    npm install
fi

echo ""
echo "请选择启动模式："
echo "1) Web界面模式 (推荐)"
echo "2) 命令行模式"
echo ""
read -p "请输入选项 (1/2): " choice

case $choice in
    1)
        echo ""
        echo "🌐 启动Web界面模式..."
        echo "📱 访问地址: http://localhost:3000"
        echo "💡 使用 Ctrl+C 停止服务器"
        echo ""
        node src/index.js serve
        ;;
    2)
        echo ""
        echo "💻 命令行模式使用说明："
        echo "   转换单个文件: node src/index.js convert email.eml -o output.pdf"
        echo "   批量转换: node src/index.js convert *.eml -o merged.pdf"
        echo ""
        read -p "请输入EML文件路径: " eml_file
        read -p "请输入输出PDF路径 (默认: output.pdf): " pdf_file

        if [ -z "$pdf_file" ]; then
            pdf_file="output.pdf"
        fi

        echo "🔄 开始转换..."
        node src/index.js convert "$eml_file" -o "$pdf_file"
        ;;
    *)
        echo "❌ 无效选项，退出程序"
        exit 1
        ;;
esac
#!/bin/bash
set -e

ZIP_FILE=$(ls -t ciel*.zip 2>/dev/null | head -n 1)

if [ -z "$ZIP_FILE" ]; then
  echo "❌ ciel_github.zip topilmadi! Avval uni Explorer'ga yukla."
    exit 1
    fi

    echo "📦 Ochilmoqda: $ZIP_FILE"
    unzip -o "$ZIP_FILE"
    rm -f "$ZIP_FILE"

    git add -A
    git commit -m "Deploy Ciel $(date '+%Y-%m-%d %H:%M')" || echo "ℹ️ Yangi o'zgarish yo'q"
    git branch -M main
    git push -u origin main

    echo "✅ Tayyor! Sayt: https://xafizullo777.github.io/ciel/"
    
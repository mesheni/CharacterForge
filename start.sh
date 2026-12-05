#!/usr/bin/env bash
# Запуск CharacterForge одной командой.
set -euo pipefail
cd "$(dirname "$0")"

mode="${1:-dev}"

usage() {
  cat <<'EOF'
Использование: ./start.sh [режим]

  dev      запустить сервер разработки и открыть браузер (по умолчанию)
  preview  собрать проект и открыть готовую версию
  build    собрать статическую версию в dist/
  test     запустить юнит-тесты
  e2e      запустить сквозные тесты Playwright
  install  переустановить зависимости
  help     показать эту справку

Примеры:
  ./start.sh
  ./start.sh preview
  ./start.sh e2e
EOF
}

command -v node >/dev/null 2>&1 || {
  echo "Node.js не найден. Установите Node.js 24 LTS: https://nodejs.org/en/download" >&2
  exit 1
}
command -v npm >/dev/null 2>&1 || {
  echo "npm не найден. Переустановите Node.js вместе с npm." >&2
  exit 1
}

major="$(node -p "process.versions.node.split('.')[0]")"
case "$major" in
  ''|*[!0-9]*) echo "Не удалось определить версию Node.js." >&2; exit 1 ;;
esac
if [ "$major" -lt 22 ]; then
  echo "Нужен Node.js 22 или новее, установлен $(node --version)." >&2
  echo "Обновите Node.js: https://nodejs.org/en/download" >&2
  exit 1
fi

case "$mode" in
  help|-h|--help) usage; exit 0 ;;
  dev|preview|build|test|e2e|install) ;;
  *)
    echo "Неизвестный режим: $mode" >&2
    echo >&2
    usage >&2
    exit 2
    ;;
esac

if [ "$mode" = "install" ]; then
  npm ci
  exit 0
fi

if [ ! -d node_modules ]; then
  echo "Устанавливаю зависимости…"
  npm ci
fi

case "$mode" in
  dev) npm run dev -- --open ;;
  build) npm run build ;;
  preview) npm run build && npm exec -- vite preview --host 127.0.0.1 --open ;;
  test) npm test ;;
  e2e)
    npx playwright install chromium
    npm run test:e2e
    ;;
esac

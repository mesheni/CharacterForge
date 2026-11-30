# Установка и запуск CharacterForge на Windows и Linux

Инструкция для запуска конструктора на локальном компьютере. macOS использует те же команды, что и Linux.

## Что понадобится

- **Node.js 24 LTS** (минимум 20.x) вместе с npm — [nodejs.org/en/download](https://nodejs.org/en/download).
- Около 500 МБ свободного места для зависимостей и сборки.
- Git — по желанию, проект можно скачать и ZIP-архивом.
- Python 3.11+ — только для служебных скриптов подготовки данных, для самого приложения не нужен.

Версию Node.js можно проверить командой:

```bash
node --version
```

Должно вывести `v20.x` или новее; рекомендуется `v24.x`.

## Быстрый запуск скриптом

В корне проекта лежат готовые скрипты: **`start.cmd`** для Windows и **`start.sh`** для Linux и macOS. Они проверяют Node.js, при необходимости устанавливают зависимости и открывают приложение в браузере. Node.js всё равно нужно установить заранее — см. следующий раздел.

**Windows** — двойной щелчок по `start.cmd` или в PowerShell:

```powershell
.\start.cmd
```

**Linux и macOS** — в папке проекта:

```bash
./start.sh
```

Если после скачивания ZIP-архива Linux-скрипт не запускается из-за прав, выполните один раз:

```bash
chmod +x start.sh
```

Режимы скриптов:

| Команда | Действие |
| --- | --- |
| `start.cmd` / `./start.sh` | Запустить сервер разработки и открыть браузер |
| `start.cmd preview` / `./start.sh preview` | Собрать проект и открыть готовую версию |
| `start.cmd build` / `./start.sh build` | Собрать статическую версию в `dist/` |
| `start.cmd test` / `./start.sh test` | Запустить юнит-тесты |
| `start.cmd e2e` / `./start.sh e2e` | Установить Chromium при необходимости и запустить сквозные тесты |
| `start.cmd install` / `./start.sh install` | Переустановить зависимости через `npm ci` |
| `start.cmd help` / `./start.sh help` | Показать справку |

Скрипты запускают те же команды npm, что описаны ниже. Ручные шаги нужны, если вы хотите управлять установкой и серверами самостоятельно.

## 1. Установить Node.js

### Windows

1. Скачайте установщик **LTS** (`.msi`) со страницы [nodejs.org](https://nodejs.org/en/download) и запустите его.
2. Оставьте компоненты по умолчанию: Node.js, npm и добавление в `PATH`.
3. **Откройте новое окно PowerShell** — текущее не увидит обновлённый `PATH`.
4. Проверьте установку:

```powershell
node --version
npm.cmd --version
```

В Windows запускайте npm как `npm.cmd`. Так команда работает и в PowerShell с политикой запуска, запрещающей `.ps1`-сценарии. Если `npm.cmd` не найден, перезапустите компьютер и проверьте `PATH`.

### Linux

Рекомендуется менеджер версий [nvm](https://github.com/nvm-sh/nvm):

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
# перезапустите терминал или выполните предложенную команду source
nvm install 24
nvm use 24
node --version
npm --version
```

Пакеты из репозитория дистрибутива часто отстают от требований Vite. Если `node --version` показывает версию ниже 20.x, установите Node.js через nvm или официальный репозиторий NodeSource.

## 2. Получить проект

Через Git:

```bash
git clone https://github.com/mesheni/CharacterForge.git
cd CharacterForge
```

Или скачайте ZIP-архив с GitHub, распакуйте его и откройте терминал в папке, где лежат `package.json` и `package-lock.json`.

## 3. Установить зависимости

Этот шаг можно пропустить при запуске через `start.cmd` или `start.sh`: скрипт установит зависимости сам, если каталога `node_modules` ещё нет.

**Windows (PowerShell):**

```powershell
npm.cmd ci
```

**Linux:**

```bash
npm ci
```

`npm ci` ставит точные версии из `package-lock.json`. Повторяйте команду после обновления проекта, если изменился `package-lock.json`. При первом запуске установка занимает несколько минут.

## 4. Запустить приложение

**Windows:**

```powershell
npm.cmd run dev
```

**Linux:**

```bash
npm run dev
```

Vite выведет адрес в строке `Local`. Откройте в браузере [http://localhost:5173](http://localhost:5173).

По умолчанию сервер слушает `0.0.0.0` и доступен с телефона или планшета в той же сети — используйте адрес из строки `Network`. Если доступ по сети не нужен, ограничьте сервер локальным интерфейсом:

```bash
npm run dev -- --host 127.0.0.1
```

Остановить сервер — `Ctrl+C` в терминале. Черновики персонажей сохраняются в IndexedDB браузера: очистка данных сайта удалит их, поэтому готовых персонажей лучше выгружать в JSON или PDF.

### Если порт занят

Vite сам выберет следующий свободный порт и покажет его в терминале. Чтобы задать порт явно:

```bash
npm run dev -- --port 5174
```

В Windows добавьте `npm.cmd` вместо `npm`. Флаг `--strictPort` запрещает автоматический выбор и завершает запуск, если порт занят.

## 5. Собрать и проверить готовую версию

```bash
npm run build
```

Команда проверяет типы (`tsc --noEmit`) и собирает статическую версию в `dist/`. Локальный предпросмотр собранного приложения:

```bash
npm exec -- vite preview --host 127.0.0.1
```

В Windows используйте `npm.cmd exec -- vite preview --host 127.0.0.1`. Откройте адрес из строки `Local` (по умолчанию `http://localhost:4173`).

Не открывайте `dist/index.html` двойным щелчком: браузер не загрузит модули по протоколу `file://`. Нужен dev-сервер, `vite preview` или статический хостинг. Для публикации загрузите содержимое `dist/` — серверный код приложению не нужен.

## 6. Запустить тесты

### Юнит-тесты

```bash
npm test
```

Однократный прогон движка правил, каталога и разбора описаний. Режим наблюдения:

```bash
npx vitest
```

Покрытие справочных описаний с разбивкой по редакциям:

```bash
npm test -- tests/details.test.ts
```

### Сквозные тесты

Один раз установите браузер Playwright:

**Windows:**

```powershell
npx playwright install chromium
```

**Linux:**

```bash
npx playwright install --with-deps chromium
```

`--with-deps` ставит системные библиотеки и может запросить пароль `sudo`. Затем:

```bash
npm run test:e2e
```

Playwright сам поднимет сервер разработки на порту 4173. Если сервер уже запущен, он будет переиспользован. Чтобы проверить приложение на другом адресе, задайте `PREVIEW_URL`.

Linux и macOS:

```bash
PREVIEW_URL=http://127.0.0.1:4173 npm run test:e2e
```

Windows PowerShell:

```powershell
$env:PREVIEW_URL='http://127.0.0.1:4173'; npm.cmd run test:e2e
```

Результаты и скриншоты падений сохраняются в `test-results/`. Отчёт открывается командой `npx playwright show-report`. Если в системе установлен свой Chromium, укажите его через переменную `CHROMIUM_PATH`.

## 7. Служебные скрипты данных

Эти команды нужны только при обновлении каталога или справочных текстов. Они обращаются к внешним сайтам, соблюдают `robots.txt` и ограничивают частоту запросов. Прогресс хранится вне репозитория, поэтому повторный запуск продолжает сбор.

Python-скрипты в Windows запускаются с флагом `-X utf8`, чтобы русский текст читался и записывался в UTF-8:

```powershell
python -X utf8 scripts/collect-spell-metadata.py --limit 20
python -X utf8 scripts/publish-reference-details.py --edition 2024 --sections species
```

В Linux:

```bash
python3 -X utf8 scripts/collect-spell-metadata.py --limit 20
python3 -X utf8 scripts/publish-reference-details.py --edition 2024 --sections species
```

Node-скрипты запускаются через `vite-node`:

```bash
npm exec -- vite-node scripts/audit-content2024.ts
npm exec -- vite-node scripts/audit-descriptions.ts
```

Полный список скриптов и их назначение — в разделе «Инструменты подготовки данных» в [README.md](README.md).

## 8. Обновить проект

```bash
git pull
npm ci
```

После обновления зависимостей перезапустите dev-сервер. Если обновление затронуло Playwright, повторите установку браузера:

```bash
npx playwright install chromium
```

## Частые проблемы

| Симптом | Решение |
| --- | --- |
| `node` или `npm` не найдены | Откройте новое окно терминала после установки Node.js; проверьте, что путь к Node.js есть в `PATH` |
| `./start.sh: Permission denied` | Выполните один раз `chmod +x start.sh` |
| PowerShell блокирует `npm` | Используйте `npm.cmd` для всех команд |
| `node --version` показывает старую версию | Установите Node.js 24 LTS через nvm (Linux) или установщик с сайта (Windows) |
| Порт 5173 занят | Откройте адрес, который вывел Vite, или задайте другой порт через `--port` |
| Пустая страница после открытия `dist/index.html` | Запустите `vite preview` или статический сервер; протокол `file://` не подходит |
| Playwright пишет `Executable doesn't exist` | Выполните `npx playwright install chromium` (в Linux — с `--with-deps`) |
| E2E-тесты не стартуют из-за порта 4173 | Остановите другой сервер на этом порту или задайте `PREVIEW_URL` для уже запущенного |
| Windows спрашивает про доступ в сеть | Разрешите доступ для частных сетей или запускайте с `--host 127.0.0.1` |
| Редакция D&D 2014 недоступна | Это ожидаемо: материалы 2014 года временно отключены в интерфейсе |

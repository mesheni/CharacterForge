# Запуск CharacterForge на Windows и Linux

Подготовьте исходники CharacterForge и установите **Node.js 24 LTS** вместе с npm. Для Windows на странице загрузки можно выбрать установщик `.msi`, для Linux — способ установки для своего дистрибутива. [Загрузка Node.js](https://nodejs.org/en/download)

## Windows

Откройте PowerShell в папке проекта, где лежат `package.json` и `package-lock.json`. Выполните команды по очереди.

```powershell
node --version
npm.cmd --version
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1
```

`npm.cmd` работает и в PowerShell с ограниченным запуском скриптов. Если после установки Node.js команда не найдена, откройте новое окно PowerShell.

## Linux

Откройте терминал в папке проекта и выполните команды.

```bash
node --version
npm --version
npm ci
npm run dev -- --host 127.0.0.1
```

## Открыть приложение

В браузере перейдите на [http://127.0.0.1:5173](http://127.0.0.1:5173). Если порт занят, откройте адрес из строки `Local` в терминале. Чтобы остановить сервер, нажмите `Ctrl+C` в терминале.

`npm ci` нужен при первом запуске и после изменения `package-lock.json`. При обычном повторном запуске достаточно команды `run dev` из раздела для вашей системы.

## Собрать и проверить готовую версию

После установки зависимостей выполните команды для вашей системы.

**Windows**

```powershell
npm.cmd run build
npm.cmd exec -- vite preview --host 127.0.0.1
```

**Linux**

```bash
npm run build
npm exec -- vite preview --host 127.0.0.1
```

Готовые файлы появятся в `dist/`. Для локальной проверки откройте адрес из строки `Local` после запуска `vite preview`. Для публикации загрузите содержимое `dist/` на статический хостинг. [Документация Vite](https://vite.dev/guide/static-deploy.html)

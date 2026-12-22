# Карта проекта CLEANER

Исходный каталог был пуст. Все перечисленные исходники, ресурсы, тесты и конфигурации созданы в рамках первой сборки. Существующих файлов проекта для изменения не было.

## Electron и общие типы

| Файл | Назначение |
| --- | --- |
| `electron/main.ts` | Окно и нативная рамка, список томов, системный диалог, проверка источника IPC, доступные пути, запуск и отмена сканирования |
| `electron/preload.ts` | Узкий интерфейс `window.cleaner` через contextBridge |
| `electron/validate.ts` | Проверка путей, прав доступа к выбранному объекту, источника и аргументов IPC, схемы настроек |
| `electron/scan.ts` | Асинхронный обход, ограничение параллелизма, фильтрация ссылок и защищённых каталогов, суммы размеров |
| `electron/temp.ts` | Проверка стандартного расположения Temp и чтение метаданных по ограниченному набору правил |
| `electron/settings.ts` | Чтение и атомарная запись настроек |
| `shared/model.ts` | Обмен данными, параметры и значения по умолчанию |
| `shared/licensing.ts` | Контракт для будущих тарифов Free, Pro и Lifetime, без платёжной системы |

## Интерфейс

| Файл | Назначение |
| --- | --- |
| `index.html`, `src/main.tsx`, `src/env.d.ts` | Политика загрузки ресурсов, начальная загрузка, типы браузерного окна |
| `src/App.tsx`, `src/state.tsx` | Навигация, панель действий, темы, прогресс, синхронизация настроек, история сеанса |
| `src/i18n/messages.ts` | Английские и русские подписи, сообщения и подсказки |
| `src/files.ts` | Представление размеров и дат, платформенные пути, категории и группы равных размеров |
| `src/components/common.tsx`, `src/components/Disk.tsx` | Диалоги, уведомления, индикаторы, пустые состояния, порог размера и диаграмма диска |
| `src/pages/Overview.tsx` | Обзор и события |
| `src/pages/Explorer.tsx` | Анализатор и крупные файлы |
| `src/pages/Tools.tsx` | Кандидаты в дубликаты и план сортировки |
| `src/pages/Temporary.tsx` | Временные файлы и подсчёт размера выделения |
| `src/pages/Settings.tsx` | Настройки и версия |
| `src/styles.css`, `src/overview.css`, `src/tools.css` | Цвета и типографика, обе темы, адаптивное расположение и уменьшенное движение |

## Сборка и тестирование

| Файлы | Назначение |
| --- | --- |
| `package.json`, `package-lock.json` | Сценарии, версии, зависимости, настройки Electron Builder |
| `tsconfig.json`, `tsconfig.main.json`, `tsconfig.tests.json` | Строгий TypeScript для React, Node.js и тестов |
| `vite.config.mts`, `scripts/dev.mjs`, `scripts/server.mjs` | Vite, Tailwind, запуск разработки и временный nonce для локальной перезагрузки |
| `build/mark.svg`, `build/icon.png`, `build/icon.ico`, `scripts/icons.mjs` | Собственный знак и экспорт значков |
| `scripts/notices.mjs` | Включение лицензий в сборку |
| `tests/renderer.test.ts`, `tests/scan.test.ts`, `tests/settings.test.ts`, `tests/temp.test.ts`, `tests/validate.test.ts` | Модульные и файловые тесты |
| `scripts/smoke.mjs` | Проверки Playwright в настоящем окне Electron |
| `.gitignore`, `.prettierrc.json` | Исключения для Git и оформление кода |
| `README.md`, `PROJECT.md` | Инструкция и карта проекта |

Каталоги `node_modules/`, `dist/` и `release/` создаются при установке и сборке. В архиве исходников они отсутствуют.

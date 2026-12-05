# Публикация

## Автоматически (после однократной настройки)

`git push` в GitHub запускает проверку расчётов, открывает все разделы в настоящем браузере, обновляет таблицы базы, публикует сайт и проверяет, что на toppro.uz появилась новая версия.

Пока секреты не заданы, сайт **не публикуется**: в запуске на вкладке Actions будет предупреждение «Сайт НЕ опубликован».

### Настройка один раз
1. Cloudflare → **My Profile → API Tokens → Create Token → Create Custom Token**. Права:
   - Account · **Cloudflare Pages** · Edit
   - Account · **D1** · Edit
2. Скопируйте токен и **Account ID** (виден на странице Workers & Pages).
3. GitHub → репозиторий → **Settings → Secrets and variables → Actions → New repository secret**:
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
4. Чтобы опубликовать уже отправленное: вкладка **Actions** → последний запуск → **Re-run all jobs**.

Токен вводите только на сайте GitHub. Не записывайте его в файлы и не пересылайте в чатах.

### Отправка сразу в оба репозитория
```
git push all main
```
Удалённый репозиторий `all` настраивается один раз на компьютере:
```
git remote add all https://github.com/yusuf2205/Calculator.git
git remote set-url --add --push all https://github.com/yusuf2205/Calculator.git
git remote set-url --add --push all https://mygithub.uz/joseph/Calculator.git
```

## Вручную
```
node --test tests/app.test.cjs
node tools/smoke.cjs
npx wrangler d1 execute calculator-sync --remote --file=schema.sql
npx wrangler pages deploy . --project-name calculator
node tools/check-live.cjs
```

## Проверка живого сайта
`node tools/check-live.cjs` сравнивает toppro.uz с репозиторием (версия, файлы), проверяет защитные заголовки, сервер и таблицы базы. Только читает. То же самое GitHub делает сам раз в сутки (Actions → «Проверка сайта»): если сайт сломан или отстал от репозитория, придёт письмо о неудачном запуске. Отключить: убрать блок `schedule` в [.github/workflows/check.yml](../.github/workflows/check.yml).

## Защитные заголовки
Файл [_headers](../_headers) перечисляет адреса, откуда странице можно брать скрипты и куда отправлять запросы. Если добавляете новую внешнюю библиотеку или службу, впишите её адрес туда, иначе браузер её заблокирует (в админке на вкладке «Ошибки» появится «Заблокировано защитой»).

## Telegram-бот
После публикации один раз откройте `https://toppro.uz/api/tg/setup?s=<WEBHOOK_SECRET>`: бот получит список команд и расчёты в любом чате. Адрес с секретом никому не пересылайте.

Чтобы работало «@calculatoru_bot труба 57х3,5 12 м» в других чатах, в [@BotFather](https://t.me/BotFather) выполните `/setinline` для бота.

## После изменения калькуляторов
Обновите страницы для поисковиков, список отложенных разделов и версию офлайн-кэша (`CACHE` в `sw.js`):
```
node tools/gen-seo.cjs
node tools/gen-lazy.cjs
```
`gen-lazy` нужен после изменений в разделах PDF, QR, фото и тестов устройств: они загружаются только при открытии (тест напомнит, если забыть).

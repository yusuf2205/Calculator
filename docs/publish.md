# Публикация

## Автоматически (после однократной настройки)

`git push` в GitHub запускает проверку расчётов, обновляет таблицы базы, публикует сайт и проверяет, что на toppro.uz появилась новая версия.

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
npx wrangler d1 execute calculator-sync --remote --file=schema.sql
npx wrangler pages deploy . --project-name calculator
```

## После изменения калькуляторов
Обновите страницы для поисковиков, список отложенных разделов и версию офлайн-кэша (`CACHE` в `sw.js`):
```
node tools/gen-seo.cjs
node tools/gen-lazy.cjs
```
`gen-lazy` нужен после изменений в разделах PDF, QR, фото и тестов устройств: они загружаются только при открытии (тест напомнит, если забыть).

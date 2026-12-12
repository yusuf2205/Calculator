/* Служебные страницы: О проекте, Контакты, Условия, Удаление данных (русский + узбекский на одной странице, как «Конфиденциальность»).
   Запуск:  node tools/gen-pages.cjs   — перезаписывает about.html, contact.html, terms.html, data-deletion.html */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), SITE = 'https://toppro.uz', BOT = 'https://t.me/calculatoru_bot', DATE = '12.12.2026';
const { PAGES_EN, PRIVACY_EN } = require('./pages-en.cjs');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const card = (h, body) => `<div class="card"><h2>${h}</h2>${body}</div>`;

const PAGES = {
  about: {
    ru: { t: 'О проекте', d: 'Калькулятор toppro.uz: расчёты, PDF, QR и инструменты для Узбекистана — на русском и узбекском, в сумах, без регистрации.', b: [
      ['Что это', '<p>«Калькулятор» (toppro.uz) — бесплатное приложение с расчётами, документами и инструментами для повседневной работы в Узбекистане: проценты и НДС, суммы прописью, кредиты, металлы и метизы по ГОСТ, строительство, компьютеры, PDF, QR-коды, текст и фото. Работает на русском и узбекском, суммы — в сумах.</p>'],
      ['Как устроено', '<ul><li>Расчёты, PDF, QR-коды и обработка фото выполняются на вашем устройстве.</li><li>Для расчётов не нужна регистрация, после первого открытия приложение работает без интернета.</li><li>Инструменты с ИИ — отдельные: они доступны после входа через Telegram, и текст отправляется в Anthropic. Подробности — в <a href="/privacy">политике конфиденциальности</a>.</li><li>Приложение можно установить на телефон или компьютер, есть версия для Android.</li></ul>'],
      ['Ошибка или идея', '<p>Нашли неточность или не хватает инструмента? Напишите через «Сообщить об ошибке» в приложении или в <a href="' + BOT + '">Telegram-бот</a>. Подробнее — на странице <a href="/contact">«Контакты»</a>.</p>'] ] },
    uz: { t: 'Loyiha haqida', d: 'Kalkulyator toppro.uz: hisob-kitoblar, PDF, QR va vositalar — rus va o‘zbek tillarida, so‘mda, ro‘yxatdan o‘tmasdan.', b: [
      ['Bu nima', '<p>«Kalkulyator» (toppro.uz) — O‘zbekistonda kundalik ish uchun bepul ilova: foiz va QQS, summa so‘z bilan, kreditlar, GOST bo‘yicha metall va metizlar, qurilish, kompyuterlar, PDF, QR-kodlar, matn va rasmlar. Rus va o‘zbek tillarida ishlaydi, summalar so‘mda.</p>'],
      ['Qanday ishlaydi', '<ul><li>Hisob-kitoblar, PDF, QR-kodlar va rasmlarni qayta ishlash qurilmangizda bajariladi.</li><li>Hisob-kitoblar uchun ro‘yxatdan o‘tish shart emas; birinchi ochilgandan keyin ilova internetsiz ishlaydi.</li><li>SI vositalari alohida: ular Telegram orqali kirgandan keyin ochiladi va matn Anthropic’ga yuboriladi. Batafsil — <a href="/privacy">maxfiylik siyosatida</a>.</li><li>Ilovani telefon yoki kompyuterga o‘rnatish mumkin, Android uchun versiya bor.</li></ul>'],
      ['Xato yoki g‘oya', '<p>Noaniqlik topdingizmi yoki vosita yetishmayaptimi? Ilovadagi «Xato haqida xabar berish» orqali yoki <a href="' + BOT + '">Telegram-bot</a>ga yozing. Batafsil — <a href="/contact">«Aloqa»</a> sahifasida.</p>'] ] },
  },
  contact: {
    ru: { t: 'Контакты', d: 'Как связаться с авторами приложения «Калькулятор» (toppro.uz): Telegram-бот и форма «Сообщить об ошибке».', b: [
      ['Написать нам', '<ul><li><b>В приложении:</b> «Сообщить об ошибке» внизу главной страницы (<a href="/#/feedback">открыть</a>). Можно указать контакт, если хотите получить ответ.</li><li><b>Telegram:</b> <a href="' + BOT + '">@calculatoru_bot</a></li></ul>'],
      ['О чём писать', '<ul><li>ошибка в расчёте или неверный результат — укажите, что ввели и что ожидали увидеть;</li><li>нужен новый инструмент или калькулятор;</li><li>вопрос о ваших данных или просьба их удалить (см. <a href="/data-deletion">«Удаление данных»</a>).</li></ul>'],
      ['Важно', '<p>Не присылайте пароли, данные банковских карт и другие секретные сведения.</p>'] ] },
    uz: { t: 'Aloqa', d: '«Kalkulyator» (toppro.uz) ilovasi mualliflari bilan bog‘lanish: Telegram-bot va «Xato haqida xabar berish» shakli.', b: [
      ['Bizga yozing', '<ul><li><b>Ilovada:</b> bosh sahifa pastidagi «Xato haqida xabar berish» (<a href="/#/feedback">ochish</a>). Javob olishni istasangiz, aloqa ma’lumotini kiriting.</li><li><b>Telegram:</b> <a href="' + BOT + '">@calculatoru_bot</a></li></ul>'],
      ['Nima haqida yozish mumkin', '<ul><li>hisob-kitobdagi xato yoki noto‘g‘ri natija — nimani kiritganingizni va nimani kutganingizni yozing;</li><li>yangi vosita yoki kalkulyator kerak;</li><li>ma’lumotlaringiz haqida savol yoki ularni o‘chirish so‘rovi (<a href="/data-deletion">«Ma’lumotlarni o‘chirish»</a>ga qarang).</li></ul>'],
      ['Muhim', '<p>Parollar, bank kartasi ma’lumotlari va boshqa maxfiy ma’lumotlarni yubormang.</p>'] ] },
  },
  terms: {
    ru: { t: 'Условия использования', d: 'Условия использования приложения «Калькулятор» (toppro.uz): бесплатный сервис, ответственность за результаты расчётов, ИИ-инструменты.', b: [
      ['Сервис', '<p>«Калькулятор» (toppro.uz) предоставляется бесплатно и «как есть». Пользуясь приложением, вы соглашаетесь с этими условиями и с <a href="/privacy">политикой конфиденциальности</a>.</p>'],
      ['Результаты расчётов', '<p>Расчёты носят справочный характер. Данные по ГОСТ и размерам, массы метизов и металлопроката, налоги, курсы валют и цены могут отличаться от фактических. Перед важными решениями (закупка, строительство, финансы, документы) проверьте результат по официальным источникам. Автор не отвечает за убытки, вызванные использованием результатов.</p>'],
      ['ИИ и документы', '<p>Ответы ИИ могут содержать ошибки. Проверяйте их сами. Сформированные документы (заявление, расписка, доверенность, предложение) — шаблоны, а не юридическая консультация; подпись в PDF — изображение, а не электронная цифровая подпись.</p>'],
      ['Ваши данные и содержимое', '<p>Вы отвечаете за файлы и тексты, которые обрабатываете, и за то, что имеете право на них. Нельзя использовать сервис для незаконных целей, для нарушения чужих прав и для нагрузки, мешающей работе сервиса. Ссылки «Поделиться» открыты всем, у кого есть ссылка.</p>'],
      ['Изменения', '<p>Мы можем менять приложение и эти условия. Актуальная редакция всегда на этой странице. Редакция от ' + DATE + '.</p>'] ] },
    uz: { t: 'Foydalanish shartlari', d: '«Kalkulyator» (toppro.uz) ilovasidan foydalanish shartlari: bepul xizmat, hisob natijalari uchun javobgarlik, SI vositalari.', b: [
      ['Xizmat', '<p>«Kalkulyator» (toppro.uz) bepul va «borligicha» taqdim etiladi. Ilovadan foydalanib, siz ushbu shartlar va <a href="/privacy">maxfiylik siyosati</a>ga rozilik bildirasiz.</p>'],
      ['Hisob natijalari', '<p>Hisob-kitoblar ma’lumot xarakteriga ega. GOST va o‘lchamlar, metizlar va prokat massalari, soliqlar, valyuta kurslari va narxlar haqiqiy qiymatlardan farq qilishi mumkin. Muhim qarorlardan oldin (xarid, qurilish, moliya, hujjatlar) natijani rasmiy manbalar bo‘yicha tekshiring. Natijalardan foydalanish sabab bo‘lgan zararlar uchun muallif javobgar emas.</p>'],
      ['SI va hujjatlar', '<p>SI javoblarida xatolar bo‘lishi mumkin. Ularni o‘zingiz tekshiring. Yaratilgan hujjatlar (ariza, tilxat, ishonchnoma, taklif) — shablonlar, yuridik maslahat emas; PDF’dagi imzo — rasm, elektron raqamli imzo emas.</p>'],
      ['Ma’lumotlaringiz va kontent', '<p>Siz qayta ishlayotgan fayl va matnlar uchun hamda ularga huquqingiz borligi uchun javobgarsiz. Xizmatdan g‘ayriqonuniy maqsadlarda, boshqalarning huquqlarini buzish uchun va xizmat ishiga xalaqit beruvchi yuklama uchun foydalanish mumkin emas. «Ulashish» havolalari havolasi bor har kimga ochiq.</p>'],
      ['O‘zgarishlar', '<p>Biz ilova va ushbu shartlarni o‘zgartirishimiz mumkin. Joriy tahrir doim shu sahifada. Tahrir sanasi: ' + DATE + '.</p>'] ] },
  },
  'data-deletion': {
    ru: { t: 'Удаление данных', d: 'Как удалить свои данные из «Калькулятора» (toppro.uz): облако, ссылки и заявки, динамические QR, устройство.', b: [
      ['Данные на вашем устройстве', '<p>Расчёты, история, сметы, настройки, диалоги с ИИ и задачи агента хранятся только в памяти браузера. Чтобы их удалить, очистите данные сайта toppro.uz в настройках браузера или удалите приложение. На сервер эти данные не отправлялись (если вы не входили в аккаунт и не включали синхронизацию).</p>'],
      ['Аккаунт и облако', '<p>Если вы входили через Telegram: откройте «Аккаунт» (значок 👤 вверху) → «Удалить мои данные из облака». Будут удалены синхронизированные данные и аккаунт; на ваших устройствах данные останутся.</p>'],
      ['Ссылки, заявки и QR', '<p>«Поделиться»-ссылки, ответы клиентов и заявки — раздел «Мои ссылки и заявки». Динамические QR — раздел «QR-коды» → ваши коды.</p>'],
      ['Сообщения об ошибках и счётчики', '<p>Автоматические отчёты о сбоях удаляются после 30 дней без повторов. Дневные счётчики ИИ и анонимная статистика не содержат ваших текстов и расчётов. Если вы отправляли сообщение через «Сообщить об ошибке» и хотите его удалить — напишите в <a href="' + BOT + '">@calculatoru_bot</a>, указав, когда оно было отправлено.</p>'],
      ['Не получается?', '<p>Напишите нам: <a href="/contact">Контакты</a>. Не присылайте пароли и данные карт.</p>'] ] },
    uz: { t: 'Ma’lumotlarni o‘chirish', d: '«Kalkulyator» (toppro.uz)dagi ma’lumotlarni o‘chirish: bulut, havolalar va arizalar, dinamik QR, qurilma.', b: [
      ['Qurilmangizdagi ma’lumotlar', '<p>Hisob-kitoblar, tarix, smetalar, sozlamalar, SI bilan suhbatlar va agent vazifalari faqat brauzer xotirasida saqlanadi. Ularni o‘chirish uchun brauzer sozlamalarida toppro.uz sayti ma’lumotlarini tozalang yoki ilovani o‘chiring. Hisobga kirmagan va sinxronlashni yoqmagan bo‘lsangiz, bu ma’lumotlar serverga yuborilmagan.</p>'],
      ['Hisob va bulut', '<p>Telegram orqali kirgan bo‘lsangiz: «Akkaunt» (tepadagi 👤 belgi) → «Ma’lumotlarimni bulutdan o‘chirish». Sinxronlangan ma’lumotlar va akkaunt o‘chiriladi; qurilmalaringizda ma’lumotlar qoladi.</p>'],
      ['Havolalar, arizalar va QR', '<p>«Ulashish» havolalari, mijoz javoblari va arizalar — «Mening havolalarim va arizalarim» bo‘limi. Dinamik QR — «QR-kodlar» bo‘limi → kodlaringiz.</p>'],
      ['Xatolar haqida xabarlar va hisoblagichlar', '<p>Avtomatik nosozlik hisobotlari takrorlanmasa, 30 kundan keyin o‘chiriladi. Kunlik SI hisoblagichlari va anonim statistika matnlaringiz va hisob-kitoblaringizni o‘z ichiga olmaydi. «Xato haqida xabar berish» orqali xabar yuborgan bo‘lsangiz va uni o‘chirmoqchi bo‘lsangiz, <a href="' + BOT + '">@calculatoru_bot</a>ga qachon yuborilganini ko‘rsatib yozing.</p>'],
      ['Chiqmayaptimi?', '<p>Bizga yozing: <a href="/contact">Aloqa</a>. Parollar va karta ma’lumotlarini yubormang.</p>'] ] },
  },
};

const REV = { ru: 'редакция от', uz: 'tahrir sanasi:', en: 'version dated' };
for (const [slug, p] of Object.entries(PAGES)) {
  p.en = PAGES_EN[slug];
  const sec = (l, id) => `<section${id ? ` id="${id}"` : ''} lang="${l}"><h1>${esc(p[l].t)}</h1><p class="mut">toppro.uz · ${REV[l]} ${DATE}</p>${p[l].b.map(([h, b]) => card(esc(h), b)).join('')}</section>`;
  const html = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(p.ru.t)} — Калькулятор</title><meta name="description" content="${esc(p.ru.d)}">
<link rel="canonical" href="${SITE}/${slug}">
<meta property="og:title" content="${esc(p.ru.t)} — Калькулятор"><meta property="og:description" content="${esc(p.ru.d)}"><meta property="og:url" content="${SITE}/${slug}"><meta property="og:image" content="${SITE}/icons/icon-512.png">
<link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="stylesheet" href="/k/page.css"></head>
<body><div class="w"><header><a href="/">🧮 Калькулятор</a><span><a href="#uz">Oʻzbekcha</a> · <a href="#en">English</a></span></header>
${sec('ru')}
${sec('uz', 'uz')}
${sec('en', 'en')}
<p class="mut"><a href="/about">О проекте</a> · <a href="/contact">Контакты</a> · <a href="/terms">Условия</a> · <a href="/privacy">Конфиденциальность</a> · <a href="/data-deletion">Удаление данных</a></p>
</div></body></html>
`;
  fs.writeFileSync(path.join(ROOT, slug + '.html'), html);
  console.log('записано', slug + '.html');
}
/* английский раздел политики конфиденциальности: вставляется в privacy.html перед закрывающими тегами */
{
  const f = path.join(ROOT, 'privacy.html');
  let h = fs.readFileSync(f, 'utf8');
  const crlf = h.includes('\r\n'), nl = crlf ? '\r\n' : '\n';
  h = h.replace(/\r?\n/g, '\n');
  const tail = '</div></body></html>';
  const i = h.indexOf('<h1 id="en"');
  if (i >= 0) h = h.slice(0, i) + tail + '\n';
  h = h.replace('<a href="#uz">Oʻzbekcha</a></header>', '<span><a href="#uz">Oʻzbekcha</a> · <a href="#en">English</a></span></header>');
  const en = '<h1 id="en" lang="en">' + esc(PRIVACY_EN.t) + '</h1>\n<p class="mut" lang="en">toppro.uz · version dated 12.12.2026</p>\n' + PRIVACY_EN.b.map(([t, b]) => '<div class="card" lang="en"><h2>' + esc(t) + '</h2>' + b + '</div>').join('\n') + '\n';
  h = h.replace(tail, () => en + tail);
  fs.writeFileSync(f, crlf ? h.replace(/\n/g, '\r\n') : h);
  console.log('записано privacy.html (English)');
}
// sitemap формирует tools/gen-seo.cjs (в нём перечислены и эти страницы)

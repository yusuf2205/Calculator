/* Каталог комплектующих для конфигуратора ПК: модели и характеристики (без цен — цену вводит пользователь, приложение её запоминает).
   Мощность p — ориентировочная пиковая потребляемая мощность, Вт. Данные справочные: перед покупкой сверяйте с карточкой товара. */
(function () {
  const TYPES = [
    { id: 'cpu', name: 'Процессор', icon: '🧠', g: 'main', filters: ['brand', 'socket'] },
    { id: 'mb', name: 'Материнская плата', icon: '🔌', g: 'main', filters: ['socket', 'mem', 'form'] },
    { id: 'ram', name: 'Оперативная память', icon: '📶', g: 'main', filters: ['ddr', 'gb'] },
    { id: 'gpu', name: 'Видеокарта', icon: '🎮', g: 'main', filters: ['brand', 'vram'] },
    { id: 'ssd', name: 'SSD', icon: '💾', g: 'main', filters: ['iface', 'size'] },
    { id: 'hdd', name: 'HDD', icon: '💽', g: 'main', filters: ['size'] },
    { id: 'psu', name: 'Блок питания', icon: '⚡', g: 'main', filters: ['watt', 'cert'] },
    { id: 'case', name: 'Корпус', icon: '🗄️', g: 'main', filters: ['form'] },
    { id: 'cooler', name: 'Кулер процессора', icon: '❄️', g: 'main', filters: ['kind'] },
    { id: 'fans', name: 'Кулер корпуса', icon: '🌀', g: 'main', filters: [] },
    { id: 'monitor', name: 'Монитор', icon: '🖥️', g: 'extra', filters: ['diag', 'res'] },
    { id: 'keyboard', name: 'Клавиатура', icon: '⌨️', g: 'extra', filters: [] },
    { id: 'mouse', name: 'Мышь', icon: '🖱️', g: 'extra', filters: [] },
    { id: 'headset', name: 'Наушники', icon: '🎧', g: 'extra', filters: [] },
    { id: 'mat', name: 'Коврик', icon: '🟦', g: 'extra', filters: [] },
    { id: 'printer', name: 'Принтер', icon: '🖨️', g: 'extra', filters: [] },
    { id: 'ups', name: 'ИБП / сетевой фильтр', icon: '🔋', g: 'extra', filters: [] },
    { id: 'other', name: 'Кабели и прочее', icon: '🔧', g: 'extra', filters: [] },
  ];
  const FILTERS = { brand: 'Бренд', socket: 'Сокет', mem: 'Память', form: 'Форм-фактор', ddr: 'Тип', gb: 'Объём', vram: 'Видеопамять', iface: 'Интерфейс', size: 'Ёмкость', watt: 'Мощность', cert: 'Сертификат', kind: 'Тип', diag: 'Диагональ', res: 'Разрешение' };
  const I = [];
  const add = (t, id, n, sp, o) => I.push(Object.assign({ t, id, n, sp: sp || '' }, o));

  /* процессоры: [название, сокет, ядра/потоки, пиковая мощность, без встроенной графики, без кулера в комплекте] */
  const cpu = (brand, rows) => rows.forEach(([n, sock, ct, p, noIgpu, noCool]) => add('cpu', 'cpu-' + n.toLowerCase().replace(/[^a-z0-9]+/g, '-'), (brand === 'Intel' ? (/^Ultra/.test(n) ? 'Intel Core ' : 'Intel Core ') : 'AMD Ryzen ') + n, `${sock} · ${ct} · до ${p} Вт${noIgpu ? ' · без видеоядра' : ''}${noCool ? ' · без кулера' : ''}`, { brand, socket: sock, p, igpu: !noIgpu, nocool: !!noCool, mem: sock === 'LGA1700' ? 'DDR4/DDR5' : sock === 'AM4' ? 'DDR4' : 'DDR5' }));
  cpu('Intel', [
    ['i3-12100F', 'LGA1700', '4/8 ядер', 89, 1], ['i5-12400F', 'LGA1700', '6/12 ядер', 117, 1], ['i5-12600KF', 'LGA1700', '10/16 ядер', 150, 1, 1], ['i7-12700KF', 'LGA1700', '12/20 ядер', 190, 1, 1], ['i9-12900KF', 'LGA1700', '16/24 ядер', 241, 1, 1],
    ['i3-13100F', 'LGA1700', '4/8 ядер', 89, 1], ['i5-13400F', 'LGA1700', '10/16 ядер', 148, 1], ['i5-13600KF', 'LGA1700', '14/20 ядер', 181, 1, 1], ['i7-13700KF', 'LGA1700', '16/24 ядер', 253, 1, 1], ['i9-13900KF', 'LGA1700', '24/32 ядра', 253, 1, 1],
    ['i3-14100F', 'LGA1700', '4/8 ядер', 110, 1], ['i5-14400F', 'LGA1700', '10/16 ядер', 148, 1], ['i5-14400', 'LGA1700', '10/16 ядер', 148, 0], ['i5-14600K', 'LGA1700', '14/20 ядер', 181, 0, 1], ['i5-14600KF', 'LGA1700', '14/20 ядер', 181, 1, 1],
    ['i7-14700', 'LGA1700', '20/28 ядер', 219, 0], ['i7-14700K', 'LGA1700', '20/28 ядер', 253, 0, 1], ['i7-14700KF', 'LGA1700', '20/28 ядер', 253, 1, 1], ['i9-14900K', 'LGA1700', '24/32 ядра', 253, 0, 1], ['i9-14900KF', 'LGA1700', '24/32 ядра', 253, 1, 1],
    ['Ultra 5 245K', 'LGA1851', '14/14 ядер', 159, 0, 1], ['Ultra 7 265K', 'LGA1851', '20/20 ядер', 250, 0, 1], ['Ultra 7 265KF', 'LGA1851', '20/20 ядер', 250, 1, 1], ['Ultra 9 285K', 'LGA1851', '24/24 ядра', 250, 0, 1],
  ]);
  cpu('AMD', [
    ['5 5500', 'AM4', '6/12 ядер', 88, 1], ['5 5600', 'AM4', '6/12 ядер', 88, 1], ['5 5600X', 'AM4', '6/12 ядер', 88, 1], ['7 5700X', 'AM4', '8/16 ядер', 88, 1], ['7 5700X3D', 'AM4', '8/16 ядер', 142, 1, 1], ['7 5800X', 'AM4', '8/16 ядер', 142, 1, 1], ['7 5800X3D', 'AM4', '8/16 ядер', 142, 1, 1], ['9 5900X', 'AM4', '12/24 ядра', 142, 1, 1], ['9 5950X', 'AM4', '16/32 ядра', 142, 1, 1],
    ['5 7500F', 'AM5', '6/12 ядер', 88, 1], ['5 7600', 'AM5', '6/12 ядер', 88, 0], ['5 7600X', 'AM5', '6/12 ядер', 142, 0, 1], ['7 7700', 'AM5', '8/16 ядер', 88, 0], ['7 7700X', 'AM5', '8/16 ядер', 142, 0, 1], ['7 7800X3D', 'AM5', '8/16 ядер', 162, 0, 1], ['9 7900', 'AM5', '12/24 ядра', 88, 0], ['9 7900X', 'AM5', '12/24 ядра', 230, 0, 1], ['9 7950X', 'AM5', '16/32 ядра', 230, 0, 1], ['9 7950X3D', 'AM5', '16/32 ядра', 162, 0, 1],
    ['5 9600X', 'AM5', '6/12 ядер', 88, 0], ['7 9700X', 'AM5', '8/16 ядер', 88, 0], ['7 9800X3D', 'AM5', '8/16 ядер', 162, 0, 1], ['9 9900X', 'AM5', '12/24 ядра', 162, 0, 1], ['9 9950X', 'AM5', '16/32 ядра', 200, 0, 1], ['9 9950X3D', 'AM5', '16/32 ядра', 200, 0, 1],
  ]);

  /* материнские платы по чипсету: сокет, поддерживаемая память, форм-факторы */
  const FORM_RANK = { 'Mini-ITX': 1, 'mATX': 2, 'ATX': 3, 'E-ATX': 4 };
  const mb = (sock, mem, chipsets) => chipsets.forEach(([chip, forms]) => forms.forEach(f => add('mb', `mb-${chip.toLowerCase()}-${mem.toLowerCase()}-${f.toLowerCase()}`, `Материнская плата ${chip}`, `${sock} · ${mem} · ${f}`, { socket: sock, mem, form: f, chip })));
  mb('LGA1700', 'DDR4', [['H610', ['mATX']], ['B660', ['mATX', 'ATX']], ['B760', ['mATX', 'ATX']], ['Z690', ['ATX']], ['Z790', ['ATX']]]);
  mb('LGA1700', 'DDR5', [['B760', ['mATX', 'ATX']], ['Z690', ['ATX']], ['Z790', ['ATX']]]);
  mb('LGA1851', 'DDR5', [['H810', ['mATX']], ['B860', ['mATX', 'ATX']], ['Z890', ['ATX']]]);
  mb('AM4', 'DDR4', [['A520', ['mATX']], ['B450', ['mATX', 'ATX']], ['B550', ['mATX', 'ATX']], ['X570', ['ATX']]]);
  mb('AM5', 'DDR5', [['A620', ['mATX']], ['B650', ['mATX', 'ATX']], ['B650E', ['ATX']], ['B840', ['mATX']], ['B850', ['ATX']], ['X670E', ['ATX']], ['X870', ['ATX']], ['X870E', ['ATX']]]);

  /* оперативная память */
  const ramKit = { 4: '1×4', 8: '1×8', 16: '2×8', 32: '2×16', 48: '2×24', 64: '2×32', 96: '2×48', 128: '4×32' };
  [['DDR4', [8, 16, 32, 64], [2666, 3200, 3600]], ['DDR5', [16, 32, 48, 64, 96, 128], [4800, 5200, 5600, 6000, 6400]]].forEach(([ddr, caps, speeds]) => caps.forEach(g => speeds.forEach(sp => add('ram', `ram-${ddr.toLowerCase()}-${g}-${sp}`, `Оперативная память ${ddr} ${g} ГБ ${sp} МГц`, `${ddr} · ${g} ГБ (${ramKit[g]}) · ${sp} МГц`, { ddr, gb: g + ' ГБ', gbn: g, speed: sp }))));

  /* видеокарты: [название, видеопамять ГБ, мощность Вт] */
  const gpu = (brand, rows) => rows.forEach(([n, gb, p]) => add('gpu', 'gpu-' + [brand, n, gb].join(' ').toLowerCase().replace(/[^a-z0-9]+/g, '-'), n + ' ' + gb + ' ГБ', `${brand} · ${gb} ГБ · до ${p} Вт`, { brand, vram: gb + ' ГБ', p }));
  gpu('NVIDIA', [['GeForce RTX 3050', 6, 70], ['GeForce RTX 3050', 8, 130], ['GeForce RTX 3060', 12, 170], ['GeForce RTX 3060 Ti', 8, 200], ['GeForce RTX 3070', 8, 220], ['GeForce RTX 3080', 10, 320],
    ['GeForce RTX 4060', 8, 115], ['GeForce RTX 4060 Ti', 8, 160], ['GeForce RTX 4060 Ti', 16, 165], ['GeForce RTX 4070', 12, 200], ['GeForce RTX 4070 SUPER', 12, 220], ['GeForce RTX 4070 Ti', 12, 285], ['GeForce RTX 4070 Ti SUPER', 16, 285], ['GeForce RTX 4080', 16, 320], ['GeForce RTX 4080 SUPER', 16, 320], ['GeForce RTX 4090', 24, 450],
    ['GeForce RTX 5050', 8, 130], ['GeForce RTX 5060', 8, 145], ['GeForce RTX 5060 Ti', 8, 180], ['GeForce RTX 5060 Ti', 16, 180], ['GeForce RTX 5070', 12, 250], ['GeForce RTX 5070 Ti', 16, 300], ['GeForce RTX 5080', 16, 360], ['GeForce RTX 5090', 32, 575]]);
  gpu('AMD', [['Radeon RX 6500 XT', 4, 107], ['Radeon RX 6600', 8, 132], ['Radeon RX 6650 XT', 8, 180], ['Radeon RX 6700 XT', 12, 230], ['Radeon RX 6750 XT', 12, 250], ['Radeon RX 6800', 16, 250],
    ['Radeon RX 7600', 8, 165], ['Radeon RX 7600 XT', 16, 190], ['Radeon RX 7700 XT', 12, 245], ['Radeon RX 7800 XT', 16, 263], ['Radeon RX 7900 GRE', 16, 260], ['Radeon RX 7900 XT', 20, 315], ['Radeon RX 7900 XTX', 24, 355],
    ['Radeon RX 9060 XT', 8, 150], ['Radeon RX 9060 XT', 16, 160], ['Radeon RX 9070', 16, 220], ['Radeon RX 9070 XT', 16, 304]]);
  gpu('Intel', [['Arc A580', 8, 185], ['Arc A750', 8, 225], ['Arc B570', 10, 150], ['Arc B580', 12, 190]]);
  add('gpu', 'gpu-integrated', 'Без видеокарты (встроенная графика процессора)', 'Нужен процессор со встроенным видеоядром', { brand: '', vram: '', p: 0, integrated: true });

  /* накопители */
  const tb = n => (n >= 1000 ? n / 1000 + ' ТБ' : n + ' ГБ');
  [256, 512, 1000, 2000, 4000].forEach(c => { add('ssd', 'ssd-sata-' + c, `SSD 2.5" SATA ${tb(c)}`, `SATA III · ${tb(c)}`, { iface: 'SATA', size: tb(c) }); add('ssd', 'ssd-nvme3-' + c, `SSD M.2 NVMe Gen3 ${tb(c)}`, `M.2 NVMe PCIe 3.0 · ${tb(c)}`, { iface: 'M.2 NVMe', size: tb(c) }); add('ssd', 'ssd-nvme4-' + c, `SSD M.2 NVMe Gen4 ${tb(c)}`, `M.2 NVMe PCIe 4.0 · ${tb(c)}`, { iface: 'M.2 NVMe', size: tb(c) }); });
  [1000, 2000].forEach(c => add('ssd', 'ssd-nvme5-' + c, `SSD M.2 NVMe Gen5 ${tb(c)}`, `M.2 NVMe PCIe 5.0 · ${tb(c)}`, { iface: 'M.2 NVMe', size: tb(c) }));
  [1000, 2000, 4000, 6000, 8000, 10000, 12000, 16000].forEach(c => add('hdd', 'hdd-' + c, `HDD 3.5" ${tb(c)} 7200 об/мин`, `SATA III · ${tb(c)} · 7200 об/мин`, { size: tb(c) }));

  /* блоки питания */
  [[400, ['80+']], [450, ['80+']], [500, ['80+ Bronze']], [550, ['80+ Bronze', '80+ Gold']], [600, ['80+ Bronze', '80+ Gold']], [650, ['80+ Bronze', '80+ Gold']], [700, ['80+ Gold']], [750, ['80+ Bronze', '80+ Gold']], [850, ['80+ Gold']], [1000, ['80+ Gold']], [1200, ['80+ Gold', '80+ Platinum']]]
    .forEach(([w, cs]) => cs.forEach(c => add('psu', `psu-${w}-${c.replace(/\W+/g, '').toLowerCase()}`, `Блок питания ${w} Вт ${c}`, `${w} Вт · ${c}`, { w, watt: w + ' Вт', cert: c })));

  /* корпуса, охлаждение */
  [['ATX Mid Tower', 'ATX'], ['mATX', 'mATX'], ['Mini-ITX', 'Mini-ITX'], ['Full Tower E-ATX', 'E-ATX']].forEach(([n, f]) => add('case', 'case-' + f.toLowerCase(), 'Корпус ' + n, `Поддержка плат до ${f}`, { form: f }));
  [['Боксовый кулер (в комплекте процессора)', 'Боксовый', 0], ['Башенный кулер 120 мм', 'Башенный', 150], ['Башенный кулер двухвентиляторный', 'Башенный', 220], ['СЖО 240 мм', 'СЖО', 250], ['СЖО 280 мм', 'СЖО', 280], ['СЖО 360 мм', 'СЖО', 320]]
    .forEach(([n, k, r]) => add('cooler', 'cooler-' + n.toLowerCase().replace(/[^a-zа-я0-9]+/g, '-'), n, k === 'Боксовый' ? 'Идёт в комплекте не со всеми процессорами' : `Рассчитан примерно до ${r} Вт`, { kind: k, rating: r, boxed: k === 'Боксовый' }));
  [['Вентилятор 120 мм', ''], ['Вентилятор 120 мм ARGB', ''], ['Набор 3 вентилятора 120 мм ARGB', ''], ['Вентилятор 140 мм', '']].forEach(([n], i) => add('fans', 'fans-' + i, n, '', {}));

  /* периферия */
  [['24"', 'FHD 1920×1080', '75 Гц'], ['24"', 'FHD 1920×1080', '144 Гц'], ['27"', 'FHD 1920×1080', '100 Гц'], ['27"', 'QHD 2560×1440', '144 Гц'], ['27"', 'QHD 2560×1440', '165 Гц'], ['27"', '4K 3840×2160', '60 Гц'], ['32"', 'QHD 2560×1440', '165 Гц'], ['32"', '4K 3840×2160', '144 Гц'], ['34"', 'UWQHD 3440×1440', '144 Гц']]
    .forEach(([d, r, hz], i) => add('monitor', 'mon-' + i, `Монитор ${d} ${r.split(' ')[0]} ${hz}`, `${d} · ${r} · ${hz}`, { diag: d, res: r.split(' ')[0] }));
  [['Клавиатура офисная проводная', ''], ['Клавиатура механическая', ''], ['Клавиатура + мышь беспроводной комплект', ''], ['Клавиатура игровая механическая RGB', '']].forEach(([n], i) => add('keyboard', 'kb-' + i, n, '', {}));
  [['Мышь офисная проводная', ''], ['Мышь беспроводная', ''], ['Мышь игровая', '']].forEach(([n], i) => add('mouse', 'ms-' + i, n, '', {}));
  [['Наушники проводные', ''], ['Гарнитура игровая', ''], ['Наушники беспроводные', '']].forEach(([n], i) => add('headset', 'hs-' + i, n, '', {}));
  [['Коврик для мыши стандартный', ''], ['Коврик для мыши большой (XL)', '']].forEach(([n], i) => add('mat', 'mat-' + i, n, '', {}));
  [['Принтер лазерный ч/б', ''], ['МФУ лазерное', ''], ['МФУ струйное', '']].forEach(([n], i) => add('printer', 'pr-' + i, n, '', {}));
  [['Сетевой фильтр 5 розеток', ''], ['ИБП 650 ВА', ''], ['ИБП 1000 ВА', ''], ['ИБП 1500 ВА', '']].forEach(([n], i) => add('ups', 'ups-' + i, n, '', {}));

  window.PCCAT = { types: TYPES, items: I, filters: FILTERS, formRank: FORM_RANK, byId: Object.fromEntries(I.map(x => [x.id, x])) };
})();

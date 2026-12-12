/* Значки на плитках калькуляторов: эмодзи или короткий знак. Новый калькулятор без значка получит значок своей категории. */
window.CALC_ICONS = {
  // проценты
  'percent-of': '%', 'what-percent': '❓', 'find-whole': '🎯', 'increase': '📈', 'decrease': '📉', 'change': '🔄', 'diff-percent': '⚖️',
  'vat': '🧾', 'discount': '🏷️', 'markup': '💹', 'compound': '🪙',
  // числа прописью
  'num2words': '✍️', 'date-words': '📅', 'tx-myip': '🌐', 'dev-json': '{ }', 'dev-base64': '🔐', 'dev-url': '🔗', 'dev-uuid': '🆔', 'dev-hash': '#️⃣', 'dev-password': '🔑', 'dev-regex': '🔍', 'dev-color': '🎨', 'dev-timestamp': '⏱️', 'dev-case': 'Aa',
  // текст и фото
  'ai-agent': '🤖', 'ai-chat': '💬', 'ai-text': '✨', 'ai-auto': '⏰', 'qr-create': '🔳', 'qr-scan': '📷', 'qr-wifi': '📶', 'qr-card': '🪪', 'qr-pay': '💳', 'qr-batch': '🏷️', 'qr-dynamic': '🔁', 'pdf-merge': '🔗', 'pdf-split': '✂️', 'pdf-extract': '📤', 'pdf-remove': '🗑️', 'pdf-organize': '🗂️', 'pdf-rotate': '🔄', 'pdf-compress': '🗜️', 'pdf-repair': '🛠️', 'pdf-ocr': '🔎', 'pdf-jpg2pdf': '🖼️', 'pdf-word2pdf': '📘', 'pdf-excel2pdf': '📗', 'pdf-ppt2pdf': '📙', 'pdf-html2pdf': '🌐', 'pdf-scan': '📷', 'pdf-pdf2jpg': '🏞️', 'pdf-pdf2word': '📝', 'pdf-pdf2excel': '📊', 'pdf-pdf2ppt': '📽️', 'pdf-pdf2md': '⌨️', 'pdf-pdfa': '🏛️', 'pdf-numbers': '🔢', 'pdf-watermark': '💧', 'pdf-crop': '🔲', 'pdf-edit': '✏️', 'pdf-sign': '✍️', 'pdf-redact': '⬛', 'pdf-forms': '📋', 'pdf-unlock': '🔓', 'pdf-protect': '🔒', 'pdf-compare': '⚖️', 'pdf-ai-summary': '🤖', 'pdf-translate': '🈯', 'pdf-flow': '⚙️', 'wk-tasks': '🗓️', 'wk-money': '👛', 'wk-files': '📁', 'wk-table': '📊', 'wk-image': '🎨', 'wk-connect': '🔌', 'tx-translit': '🔤', 'tx-layout': '⌨️', 'tx-clean': '🧹', 'tx-count': '🔢', 'tx-messages': '💬', 'tx-forms': '📝', 'tx-ocr': '🔎',
  'ph-resize': '🗜️', 'ph-pdf': '📄', 'ph-scan': '🖨️', 'ph-id': '🪪', 'ph-redact': '⬛', 'ph-mark': '💧', 'ph-card': '🛍️', 'ph-convert': '🔄', 'calories': '🔥', 'gen-barcode': '𝄃𝄃', 'tx-diff': '🔀', 'dev-markdown': '📝', 'dev-csv-json': '🔃', 'dev-base64-img': '🖼️', 'ph-svg2png': '🎨', 'dev-lorem': '📃', 'fl-ogg2mp3': '🎵', 'fl-xlsx2csv': '📊', 'fuel': '⛽', 'bmr': '🫀', 'time-pomodoro': '🍅', 'workdays': '🗓️', 'age': '🎂', 'date-add': '➕', 'days-until': '⏳', 'time-diff': '🕐', 'fraction': '➗', 'tip': '🧾', 'simple-interest': '💹', 'savings': '🐖', 'roman': '🏛️', 'time-zones': '🌍', 'time-stopwatch': '⏱️', 'time-timer': '⏲️',
  // финансы
  'loan': '🏦', 'deposit': '🐷', 'salary': '💼', 'currency': '💱',
  // металлы
  'metal-weight': '🏗️', 'sheet-hot': '🔥', 'sheet-cold': '❄️', 'budget-mass': '💰', 'density': '🧪', 'by-volume': '🛢️',
  'length-by-mass': '📏', 'busbar': '⚡', 'flange-gost': '⭕', 'aluminum-gost': 'Al', 'stainless-gost': '✨',
  // метизы
  'bolt': '🔩', 'nut': '⬢', 'washer': '◎', 'screw-pcs': '🔢', 'torque': '🔧', 'thread': '🌀', 'fastener-gost': '📘', 'pin-taper': '📍',
  // строительство
  'concrete': '🏗️', 'brick': '🧱', 'tile': '🔲', 'paint': '🎨', 'wallpaper': '🖼️', 'laminate': '🪵', 'roof': '🏠', 'drywall': '📐',
  // компьютеры
  'pc-build': '🖥️', 'pc-power-cost': '💡', 'ups-time': '🔋', 'download-time': '⬇️', 'cctv-storage': '📹', 'raid': '💾', 'monitor-ppi': '📺',
  'lan-cable': '🔌', 'ip-subnet': '🌐',
  // проверка устройств
  'dt-report': '📋', 'dt-screen': '🖥️', 'dt-touch': '👆', 'dt-keyboard': '⌨️', 'dt-mouse': '🖱️', 'dt-sound': '🔊', 'dt-mic': '🎤', 'dt-camera': '📷',
  'dt-battery': '🔋', 'dt-phone': '📳', 'dt-net': '📶', 'dt-speed': '🚀', 'dt-info': 'ℹ️',
  // математика и геометрия
  'calc': '🧮', 'quadratic': 'x²', 'power-root': '√', 'proportion': '∶', 'gcd-lcm': '➗', 'factor': '🧩', 'average': '📊', 'base': '01',
  'area': '🔷', 'volume': '🧊', 'pythagoras': '📐',
  // разное
  'converter': '🔁', 'bmi': '🏃', 'dates': '📅',
};

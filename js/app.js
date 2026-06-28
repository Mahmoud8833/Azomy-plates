// =============================================================
// مزاد لوحات السيارات — app.js
// =============================================================

// ---------------------------------------------------------------------------
// UTILITY
// ---------------------------------------------------------------------------

/** Returns true while a countdown is live (used to gate plate editing). */
function isAuctionLive() {
  const panel = document.querySelector('.upper-panel');
  return !!panel && panel.classList.contains('timer-running');
}

// ---------------------------------------------------------------------------
// MODULE: Shared keyboard overlay
// ---------------------------------------------------------------------------
// Single source of truth for open/close state.
// Both the letter and number keyboards call into window._overlay so the logic
// can never silently drift out of sync.
(function () {
  const overlay      = document.getElementById('keyboardOverlay');
  const backdrop     = document.getElementById('overlayBackdrop');
  const overlayLabel = document.getElementById('overlayLabel');
  const letterKbd    = document.getElementById('letterKeyboard');
  const numberKbd    = document.getElementById('numberKeyboard');

  let currentType = null;         // 'letter' | 'number' | null
  const closeListeners = [];      // callbacks fired after close()

  function open(type) {
    currentType = type;
    overlayLabel.textContent = type === 'letter' ? 'الحروف' : 'الأرقام';

    // Use the HTML `hidden` attribute kept in sync via property (not style)
    letterKbd.hidden = type !== 'letter';
    numberKbd.hidden = type !== 'number';

    overlay.classList.add('open');
    backdrop.classList.add('open');
  }

  function close() {
    overlay.classList.remove('open');
    backdrop.classList.remove('open');
    const closedType = currentType;
    currentType = null;
    closeListeners.forEach((fn) => fn(closedType));
  }

  // Backdrop click: close keyboard only if it is the open overlay.
  // The confirm sheet also uses the same backdrop; this guard prevents
  // a backdrop tap while the confirm sheet is open from double-firing.
  backdrop.addEventListener('click', () => {
    if (overlay.classList.contains('open')) close();
  });

  window._overlay = { open, close, onClose: (fn) => closeListeners.push(fn) };
})();

// ---------------------------------------------------------------------------
// MODULE: Auction flow — early-stop confirmation + final result modal
// ---------------------------------------------------------------------------
(function () {
  const confirmSheet    = document.getElementById('stopConfirmSheet');
  const confirmEndBtn   = document.getElementById('confirmEndBtn');
  const confirmCancelBtn = document.getElementById('confirmCancelBtn');
  const backdrop        = document.getElementById('overlayBackdrop');
  const resultModal     = document.getElementById('resultModal');
  const resultPlateWrap = document.getElementById('resultPlateWrap');
  const resultPrice     = document.getElementById('resultPrice');
  const resultCloseBtn  = document.getElementById('resultCloseBtn');
  const plateDisplay    = document.getElementById('plateDisplay');
  const priceInput      = document.getElementById('priceInput');

  function openConfirmSheet() {
    confirmSheet.classList.add('open');
    backdrop.classList.add('open');
  }

  function closeConfirmSheet() {
    confirmSheet.classList.remove('open');
    backdrop.classList.remove('open');
  }

  function showResult() {
    // Clone the live plate so the result screen always matches what was
    // shown on-screen — shape classes, filled slots, background image.
    resultPlateWrap.innerHTML = '';
    resultPlateWrap.appendChild(plateDisplay.cloneNode(true));
    resultPrice.textContent = (priceInput.value || '0').trim();
    resultModal.classList.add('open');
  }

  function closeResult() {
    resultModal.classList.remove('open');
    resultPlateWrap.innerHTML = '';
    window._timer.returnToSetupMode();
  }

  // Backdrop tap while confirm sheet is open → cancel (resume timer).
  backdrop.addEventListener('click', () => {
    if (confirmSheet.classList.contains('open')) {
      closeConfirmSheet();
      window._timer.resume();
    }
  });

  confirmEndBtn.addEventListener('click', () => {
    closeConfirmSheet();
    showResult();
  });

  confirmCancelBtn.addEventListener('click', () => {
    closeConfirmSheet();
    window._timer.resume();
  });

  resultCloseBtn.addEventListener('click', closeResult);

  window._auction = {
    confirmEarlyStop: openConfirmSheet,
    finish: showResult,   // natural timer-zero finish skips the confirm step
  };
})();

// ---------------------------------------------------------------------------
// MODULE: Price input auto-size
// ---------------------------------------------------------------------------
(function () {
  const priceInput = document.getElementById('priceInput');
  if (!priceInput) return;

  function resize() {
    priceInput.style.width = Math.max(2, priceInput.value.length) + 'ch';
  }

  priceInput.addEventListener('input', resize);
  resize();
})();

// ---------------------------------------------------------------------------
// MODULE: Countdown timer
// ---------------------------------------------------------------------------
(function () {
  const display       = document.getElementById('timerDisplay');
  const hoursInput    = document.getElementById('timerHours');
  const minutesInput  = document.getElementById('timerMinutes');
  const secondsInput  = document.getElementById('timerSeconds');
  const startBtn      = document.getElementById('timerStartBtn');
  const stopBtn       = document.getElementById('timerStopBtn');
  const timerSetup    = document.getElementById('timerSetup');
  const upperPanel    = document.querySelector('.upper-panel');
  const lowerPanel    = document.querySelector('.lower-panel');
  const inputs        = [hoursInput, minutesInput, secondsInput];

  let remainingSeconds = 0;
  let intervalId       = null;

  function format(totalSeconds) {
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
  }

  function readInputsSeconds() {
    const h = Math.max(Number(hoursInput.value)   || 0, 0);
    const m = Math.min(Math.max(Number(minutesInput.value) || 0, 0), 59);
    const s = Math.min(Math.max(Number(secondsInput.value) || 0, 0), 59);
    return h * 3600 + m * 60 + s;
  }

  function stopInterval() {
    if (intervalId) { clearInterval(intervalId); intervalId = null; }
  }

  function tick() {
    if (remainingSeconds <= 0) {
      stopInterval();
      display.textContent = format(0);
      window._auction.finish();
      return;
    }
    remainingSeconds -= 1;
    display.textContent = format(remainingSeconds);
  }

  function enterRunningMode() {
    inputs.forEach((i) => (i.disabled = true));
    startBtn.disabled = true;
    timerSetup.style.display = 'none';
    stopBtn.hidden = false;
    upperPanel.classList.add('timer-running');
    lowerPanel.classList.add('timer-running');
  }

  function returnToSetupMode() {
    stopInterval();
    remainingSeconds = 0;
    display.textContent = format(0);
    timerSetup.style.display = '';
    stopBtn.hidden = true;
    upperPanel.classList.remove('timer-running');
    lowerPanel.classList.remove('timer-running');
    inputs.forEach((i) => (i.disabled = false));
    startBtn.disabled = false;
    hoursInput.value   = 0;
    minutesInput.value = 0;
    secondsInput.value = 0;
    display.textContent = format(readInputsSeconds());
    if (window._plateTilt) window._plateTilt.reset();
  }

  startBtn.addEventListener('click', () => {
    remainingSeconds = readInputsSeconds();
    if (remainingSeconds <= 0) return;
    display.textContent = format(remainingSeconds);
    enterRunningMode();
    stopInterval();
    intervalId = setInterval(tick, 1000);
  });

  stopBtn.addEventListener('click', () => {
    stopInterval();
    window._auction.confirmEarlyStop();
  });

  inputs.forEach((input) =>
    input.addEventListener('input', () => {
      display.textContent = format(readInputsSeconds());
    }),
  );

  display.textContent = format(readInputsSeconds());

  window._timer = {
    resume() {
      if (remainingSeconds > 0 && !intervalId) {
        intervalId = setInterval(tick, 1000);
      }
    },
    returnToSetupMode,
  };
})();

// ---------------------------------------------------------------------------
// MODULE: Plate selector
// ---------------------------------------------------------------------------
(function () {
  const PLATE_DATA = {
    'plate-1':       { src: 'assets/plates/plate-1.svg',       letters: 'dual' },
    'plate-2':       { src: 'assets/plates/plate-2.svg',       letters: 'dual' },
    'plate-3':       { src: 'assets/plates/plate-3.svg',       letters: 'dual' },
    'plate-4':       { src: 'assets/plates/plate-4.svg',       letters: 'dual' },
    'plate-5':       { src: 'assets/plates/plate-5.svg',       letters: 'dual' },
    'plate-6':       { src: 'assets/plates/plate-6.svg',       letters: 'dual' },
    'plate-7':       { src: 'assets/plates/plate-7.svg',       letters: 'dual' },
    'plate-8':       { src: 'assets/plates/plate-8.svg',       letters: 'dual' },
    'plate-9':       { src: 'assets/plates/plate-9.svg',       letters: 'dual' },
    'ar-blue-long':  { src: 'assets/plates/ar-blue-long.svg',  letters: 'ar'   },
    'ar-blue-wide':  { src: 'assets/plates/ar-blue-wide.svg',  letters: 'ar'   },
    'ar-green-log':  { src: 'assets/plates/ar-green-log.svg',  letters: 'ar'   },
    'ar-white-long': { src: 'assets/plates/ar-white-long.svg', letters: 'ar'   },
    'ar-white-wide': { src: 'assets/plates/ar-white-wide.svg', letters: 'ar'   },
    'ar-yellow-logo':{ src: 'assets/plates/ar-yellow-logo.svg',letters: 'ar'   },
    'en-plate':      { src: 'assets/plates/en-plate.svg',      letters: 'en'   },
  };

  const PLATE_LABELS = {
    'plate-1':       'لوحة خاص - نمط ١',
    'plate-2':       'لوحة خاص - نمط ٢',
    'plate-3':       'لوحة خاص - نمط ٣',
    'plate-4':       'لوحة خاص - نمط ٤',
    'plate-5':       'لوحة خاص - نمط ٥',
    'plate-6':       'لوحة مربعة - نمط ١',
    'plate-7':       'لوحة مربعة - نمط ٢',
    'plate-8':       'لوحة رياضية - نمط ٦',
    'plate-9':       'لوحة رياضية - نمط ٧',
    'ar-blue-long':  'خصوصي بشعار - أزرق طويل',
    'ar-blue-wide':  'خصوصي بشعار - أزرق عريض',
    'ar-green-log':  'خصوصي بشعار - أخضر',
    'ar-white-long': 'خصوصي بشعار - أبيض طويل',
    'ar-white-wide': 'خصوصي بشعار - أبيض عريض',
    'ar-yellow-logo':'خصوصي بشعار - ذهبي',
    'en-plate':      'لوحة إنجليزية',
  };

  const PLATE_CATEGORIES = {
    'plate-1':       'personal',
    'plate-2':       'personal',
    'plate-3':       'personal',
    'plate-4':       'personal',
    'plate-5':       'personal',
    'plate-6':       'sport',
    'plate-7':       'transport',
    'plate-8':       'sport',
    'plate-9':       'transport',
    'ar-blue-long':  'transport',
    'ar-blue-wide':  'transport',
    'ar-green-log':  'personal',
    'ar-white-long': 'personal',
    'ar-white-wide': 'personal',
    'ar-yellow-logo':'personal',
    'en-plate':      'personal',
  };

  const plateImg      = document.getElementById('plateBgImg');
  const plateDisplay  = document.getElementById('plateDisplay');
  const plateTypeLabel = document.getElementById('plateTypeLabel');
  const options       = Array.from(document.querySelectorAll('.plate-option'));
  const ALL_SHAPE_CLASSES = Object.keys(PLATE_DATA).map((id) => 'shape-' + id);

  // Stamp data-category on each option at load time (used by filter bar)
  options.forEach((opt) => {
    const cat = PLATE_CATEGORIES[opt.dataset.plateId];
    if (cat) opt.dataset.category = cat;
  });

  options.forEach((opt) => {
    opt.addEventListener('click', () => {
      const id   = opt.dataset.plateId;
      const data = PLATE_DATA[id];
      if (!data) return;

      plateImg.src = data.src;

      plateDisplay.classList.remove('letters-dual', 'letters-ar', 'letters-en');
      plateDisplay.classList.add('letters-' + data.letters);

      plateDisplay.classList.remove(...ALL_SHAPE_CLASSES);
      plateDisplay.classList.add('shape-' + id);

      if (plateTypeLabel && PLATE_LABELS[id]) {
        plateTypeLabel.textContent = PLATE_LABELS[id];
      }

      options.forEach((o) => o.classList.remove('active'));
      opt.classList.add('active');

      // Re-render slots under the new plate's CSS rules without losing data
      if (typeof window._refreshLetterSlots === 'function') window._refreshLetterSlots();
      if (typeof window._refreshNumberSlots  === 'function') window._refreshNumberSlots();
    });
  });
})();

// ---------------------------------------------------------------------------
// MODULE: Letter keyboard
// ---------------------------------------------------------------------------
(function () {
  const LETTER_PAIRS = [
    { ar:'assets/letters/ar/a.svg', en:'assets/letters/en/a.svg', arLabel:'ا',  enLabel:'A' },
    { ar:'assets/letters/ar/b.svg', en:'assets/letters/en/b.svg', arLabel:'ب',  enLabel:'B' },
    { ar:'assets/letters/ar/j.svg', en:'assets/letters/en/j.svg', arLabel:'ح',  enLabel:'J' },
    { ar:'assets/letters/ar/d.svg', en:'assets/letters/en/d.svg', arLabel:'د',  enLabel:'D' },
    { ar:'assets/letters/ar/r.svg', en:'assets/letters/en/r.svg', arLabel:'ر',  enLabel:'R' },
    { ar:'assets/letters/ar/s.svg', en:'assets/letters/en/s.svg', arLabel:'س',  enLabel:'S' },
    { ar:'assets/letters/ar/x.svg', en:'assets/letters/en/x.svg', arLabel:'ص',  enLabel:'X' },
    { ar:'assets/letters/ar/t.svg', en:'assets/letters/en/t.svg', arLabel:'ط',  enLabel:'T' },
    { ar:'assets/letters/ar/e.svg', en:'assets/letters/en/e.svg', arLabel:'ع',  enLabel:'E' },
    { ar:'assets/letters/ar/g.svg', en:'assets/letters/en/g.svg', arLabel:'ق',  enLabel:'G' },
    { ar:'assets/letters/ar/k.svg', en:'assets/letters/en/k.svg', arLabel:'ك',  enLabel:'K' },
    { ar:'assets/letters/ar/l.svg', en:'assets/letters/en/l.svg', arLabel:'ل',  enLabel:'L' },
    { ar:'assets/letters/ar/z.svg', en:'assets/letters/en/z.svg', arLabel:'م',  enLabel:'Z' },
    { ar:'assets/letters/ar/n.svg', en:'assets/letters/en/n.svg', arLabel:'ن',  enLabel:'N' },
    { ar:'assets/letters/ar/h.svg', en:'assets/letters/en/h.svg', arLabel:'ه',  enLabel:'H' },
    { ar:'assets/letters/ar/u.svg', en:'assets/letters/en/u.svg', arLabel:'و',  enLabel:'U' },
    { ar:'assets/letters/ar/v.svg', en:'assets/letters/en/v.svg', arLabel:'ى',  enLabel:'V' },
  ];

  const letterKbd         = document.getElementById('letterKeyboard');
  const letterSlotsEl     = document.getElementById('letterSlots');
  const letterKeyBtns     = Array.from(letterKbd.querySelectorAll('.key-btn'));
  const letterSlotEls     = Array.from(letterSlotsEl.querySelectorAll('.plate-slot'));
  const letterInputSlots  = Array.from(document.querySelectorAll('#letterInputDisplay .input-slot'));

  // null = empty, otherwise index into LETTER_PAIRS
  const state = letterSlotEls.map(() => null);

  function renderPlateSlots() {
    letterSlotEls.forEach((el, i) => {
      const arSpan = el.querySelector('.slot-ar');
      const enSpan = el.querySelector('.slot-en');
      if (state[i] === null) {
        arSpan.innerHTML = '';
        enSpan.innerHTML = '';
        el.classList.remove('filled');
      } else {
        const p = LETTER_PAIRS[state[i]];
        arSpan.innerHTML = `<img src="${p.ar}" alt="${p.arLabel}">`;
        enSpan.innerHTML = `<img src="${p.en}" alt="${p.enLabel}">`;
        el.classList.add('filled');
      }
    });
    const full = state.every((s) => s !== null);
    letterKeyBtns.forEach((btn) => (btn.disabled = full));
  }

  function renderInputDisplay() {
    letterInputSlots.forEach((el, i) => {
      if (state[i] === null) {
        el.innerHTML = '<span class="slot-plus" aria-hidden="true">+</span>';
        el.classList.remove('filled');
      } else {
        const p = LETTER_PAIRS[state[i]];
        el.innerHTML =
          `<img class="slot-char-img" src="${p.ar}" alt="${p.arLabel}">` +
          `<img class="slot-en-img"   src="${p.en}" alt="${p.enLabel}">`;
        el.classList.add('filled');
      }
    });
  }

  // Collapse trailing empty plate slots once the overlay closes so the
  // filled letters center properly inside the plate area.
  function collapseTrailing() {
    letterSlotEls.forEach((el, i) => {
      el.classList.toggle(
        'empty-collapsed',
        state[i] === null && state.slice(i).every((s) => s === null),
      );
    });
  }

  function uncollapse() {
    letterSlotEls.forEach((el) => el.classList.remove('empty-collapsed'));
  }

  window._overlay.onClose((type) => {
    if (type === 'letter') collapseTrailing();
  });

  letterInputSlots.forEach((el, i) => {
    el.addEventListener('click', () => {
      if (state[i] !== null) {
        state[i] = null;
        renderPlateSlots();
        renderInputDisplay();
        uncollapse();
      } else {
        uncollapse();
        window._overlay.open('letter');
      }
    });
  });

  letterKeyBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const emptyIdx = state.findIndex((s) => s === null);
      if (emptyIdx === -1) return;
      state[emptyIdx] = Number(btn.dataset.letterIndex);
      renderPlateSlots();
      renderInputDisplay();
      if (state.every((s) => s !== null)) window._overlay.close();
    });
  });

  letterSlotEls.forEach((el, i) => {
    el.addEventListener('click', () => {
      if (isAuctionLive()) return;
      if (state[i] !== null) {
        state[i] = null;
        renderPlateSlots();
        renderInputDisplay();
        uncollapse();
      }
    });
  });

  renderPlateSlots();
  renderInputDisplay();

  window._refreshLetterSlots = () => { renderPlateSlots(); renderInputDisplay(); };
})();

// ---------------------------------------------------------------------------
// MODULE: Number keyboard
// ---------------------------------------------------------------------------
(function () {
  const NUMBER_PAIRS = [
    { ar:'assets/numbers/ar/0.svg', en:'assets/numbers/en/0.svg', arLabel:'٠', enLabel:'0' },
    { ar:'assets/numbers/ar/1.svg', en:'assets/numbers/en/1.svg', arLabel:'١', enLabel:'1' },
    { ar:'assets/numbers/ar/2.svg', en:'assets/numbers/en/2.svg', arLabel:'٢', enLabel:'2' },
    { ar:'assets/numbers/ar/3.svg', en:'assets/numbers/en/3.svg', arLabel:'٣', enLabel:'3' },
    { ar:'assets/numbers/ar/4.svg', en:'assets/numbers/en/4.svg', arLabel:'٤', enLabel:'4' },
    { ar:'assets/numbers/ar/5.svg', en:'assets/numbers/en/5.svg', arLabel:'٥', enLabel:'5' },
    { ar:'assets/numbers/ar/6.svg', en:'assets/numbers/en/6.svg', arLabel:'٦', enLabel:'6' },
    { ar:'assets/numbers/ar/7.svg', en:'assets/numbers/en/7.svg', arLabel:'٧', enLabel:'7' },
    { ar:'assets/numbers/ar/8.svg', en:'assets/numbers/en/8.svg', arLabel:'٨', enLabel:'8' },
    { ar:'assets/numbers/ar/9.svg', en:'assets/numbers/en/9.svg', arLabel:'٩', enLabel:'9' },
  ];

  const numberKbd        = document.getElementById('numberKeyboard');
  const numberSlotsEl    = document.getElementById('numberSlots');
  const numberKeyBtns    = Array.from(numberKbd.querySelectorAll('.key-btn'));
  const numberSlotEls    = Array.from(numberSlotsEl.querySelectorAll('.plate-slot'));
  const numberInputSlots = Array.from(document.querySelectorAll('#numberInputDisplay .input-slot'));

  const state = numberSlotEls.map(() => null);

  function renderPlateSlots() {
    numberSlotEls.forEach((el, i) => {
      const arSpan = el.querySelector('.slot-ar');
      const enSpan = el.querySelector('.slot-en');
      if (state[i] === null) {
        arSpan.innerHTML = '';
        enSpan.innerHTML = '';
        el.classList.remove('filled');
      } else {
        const p = NUMBER_PAIRS[state[i]];
        arSpan.innerHTML = `<img src="${p.ar}" alt="${p.arLabel}">`;
        enSpan.innerHTML = `<img src="${p.en}" alt="${p.enLabel}">`;
        el.classList.add('filled');
      }
    });
    const full = state.every((s) => s !== null);
    numberKeyBtns.forEach((btn) => (btn.disabled = full));
  }

  function renderInputDisplay() {
    numberInputSlots.forEach((el, i) => {
      if (state[i] === null) {
        el.innerHTML = '<span class="slot-plus" aria-hidden="true">+</span>';
        el.classList.remove('filled');
      } else {
        const p = NUMBER_PAIRS[state[i]];
        el.innerHTML =
          `<img class="slot-char-img" src="${p.ar}" alt="${p.arLabel}">` +
          `<img class="slot-en-img"   src="${p.en}" alt="${p.enLabel}">`;
        el.classList.add('filled');
      }
    });
  }

  function collapseTrailing() {
    numberSlotEls.forEach((el, i) => {
      el.classList.toggle(
        'empty-collapsed',
        state[i] === null && state.slice(i).every((s) => s === null),
      );
    });
  }

  function uncollapse() {
    numberSlotEls.forEach((el) => el.classList.remove('empty-collapsed'));
  }

  window._overlay.onClose((type) => {
    if (type === 'number') collapseTrailing();
  });

  numberInputSlots.forEach((el, i) => {
    el.addEventListener('click', () => {
      if (state[i] !== null) {
        state[i] = null;
        renderPlateSlots();
        renderInputDisplay();
        uncollapse();
      } else {
        uncollapse();
        window._overlay.open('number');
      }
    });
  });

  numberKeyBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const emptyIdx = state.findIndex((s) => s === null);
      if (emptyIdx === -1) return;
      state[emptyIdx] = Number(btn.dataset.numberIndex);
      renderPlateSlots();
      renderInputDisplay();
      if (state.every((s) => s !== null)) window._overlay.close();
    });
  });

  numberSlotEls.forEach((el, i) => {
    el.addEventListener('click', () => {
      if (isAuctionLive()) return;
      if (state[i] !== null) {
        state[i] = null;
        renderPlateSlots();
        renderInputDisplay();
        uncollapse();
      }
    });
  });

  renderPlateSlots();
  renderInputDisplay();

  window._refreshNumberSlots = () => { renderPlateSlots(); renderInputDisplay(); };
})();

// ---------------------------------------------------------------------------
// MODULE: Filter bar
// ---------------------------------------------------------------------------
(function () {
  const filterBtns   = Array.from(document.querySelectorAll('.filter-btn'));
  const plateOptions = Array.from(document.querySelectorAll('.plate-option'));

  // Fallback category for any option missing data-category
  plateOptions.forEach((opt) => {
    if (!opt.dataset.category) opt.dataset.category = 'personal';
  });

  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const filter = btn.dataset.filter;

      filterBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');

      plateOptions.forEach((opt) => {
        opt.style.display =
          filter === 'all' || opt.dataset.category === filter ? '' : 'none';
      });
    });
  });
})();

// ---------------------------------------------------------------------------
// MODULE: 3-D tilt effect on the plate (auction mode only)
// ---------------------------------------------------------------------------
(function () {
  const plateSection = document.querySelector('.plate-section');
  const plateDisplay = document.getElementById('plateDisplay');
  if (!plateSection || !plateDisplay) return;

  const MAX_TILT  = 7;      // degrees — subtle, premium feel
  const SCALE     = 1.015;

  function applyTilt(clientX, clientY) {
    const rect = plateDisplay.getBoundingClientRect();
    const px   = (clientX - rect.left)  / rect.width;
    const py   = (clientY - rect.top)   / rect.height;
    const rotY = (px - 0.5) *  2 * MAX_TILT;
    const rotX = (0.5 - py) *  2 * MAX_TILT;

    plateDisplay.style.transition = 'transform 0.05s linear, box-shadow 0.05s linear';
    plateDisplay.style.transform  =
      `rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) scale(${SCALE})`;

    const sx = (px - 0.5) * -22;
    const sy = (py - 0.5) * -22 + 16;
    plateDisplay.style.boxShadow = `${sx.toFixed(1)}px ${sy.toFixed(1)}px 36px rgba(0,0,0,0.32)`;
  }

  function resetTilt() {
    plateDisplay.style.transition = 'transform 0.45s ease, box-shadow 0.45s ease';
    plateDisplay.style.transform  = 'rotateX(0deg) rotateY(0deg) scale(1)';
    plateDisplay.style.boxShadow  = '';
  }

  plateSection.addEventListener('pointermove',   (e) => { if (isAuctionLive()) applyTilt(e.clientX, e.clientY); });
  plateSection.addEventListener('pointerleave',  resetTilt);
  plateSection.addEventListener('pointerup',     resetTilt);
  plateSection.addEventListener('pointercancel', resetTilt);

  window._plateTilt = { reset: resetTilt };
})();

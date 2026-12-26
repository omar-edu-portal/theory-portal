(function () {
  var NAME_KEY = 'theory-name.v1', DONE_KEY = 'theory-done.v1', TASKS_KEY = 'theory-tasks.v1';

  function read(key, fallback) {
    try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function arNum(n) { return String(n).split('').map(function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }).join(''); }
  function partsWord(n) { return n >= 3 && n <= 10 ? 'أجزاء' : 'جزء'; }
  function today() {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    } catch (e) { return new Date().toISOString().slice(0, 10); }
  }
  function daysUntil(dateStr, t) {
    return Math.round((Date.parse(dateStr + 'T00:00:00Z') - Date.parse(t + 'T00:00:00Z')) / 86400000);
  }
  function daysLeftLabel(n) {
    if (n <= 0) return 'النهارده';
    if (n === 1) return 'فاضل يوم';
    if (n === 2) return 'فاضل يومين';
    if (n < 11) return 'فاضل ' + arNum(n) + ' أيام';
    return 'فاضل ' + arNum(n) + ' يوم';
  }
  function tick(on) {
    return '<span class="study-tick' + (on ? ' is-on' : '') + '" aria-hidden="true">' +
      (on ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12l5 5L20 6"/></svg>' : '') + '</span>';
  }

  var state = {
    name: (read(NAME_KEY, '') || '').trim(),
    draft: '',
    subject: null,
    quizIdx: null,
    qi: 0,
    picks: [],
    finished: false,
    sheet: false,
    videosOpen: true,
    pdfOpen: false,
    done: read(DONE_KEY, {}) || {},
    tasks: read(TASKS_KEY, {}) || {}
  };

  var app = document.getElementById('app');
  var T = today();

  function subjectById(id) {
    for (var i = 0; i < SUBJECTS.length; i++) if (SUBJECTS[i].id === id) return SUBJECTS[i];
    return null;
  }

  function pagesOf(id) {
    var s = subjectById(id);
    if (!s || !s.pdf) return [];
    var out = [];
    for (var i = 1; i <= s.pdf.pages; i++) {
      out.push('pages/' + id + '-' + (i < 10 ? '0' + i : String(i)) + '.webp');
    }
    return out;
  }

  function header(fact, intro) {
    return '<header class="study-header"><h1 class="study-h1">' + esc(state.subject ? 'شرح المواد — امتحانات النظري' : 'أهلاً بيك') + '</h1>' +
      '<p class="study-fact">' + esc(fact) + '</p>' +
      (intro ? '<p class="study-intro">' + esc(intro) + '</p>' : '') + '</header>';
  }

  function footer() {
    return '<footer class="study-footer">' +
      '<p class="study-footer-line">جميع الحقوق محفوظة © 2026</p>' +
      '<p class="study-footer-code" dir="ltr">&lt;Designed by=<span class="study-footer-name">"Omar Ayman"</span> andPowered=true /&gt;</p>' +
      '</footer>';
  }

  function gate() {
    return '<div class="study-surface">' +
      '<header class="study-header"><h1 class="study-h1">أهلاً بيك</h1>' +
      '<p class="study-fact">ثمانية مواد · من ٣١ ديسمبر لـ ٢١ يناير</p>' +
      '<p class="study-intro">اكتب اسمك الأول، وبعدها هتلاقي كل مواد النظري بالترتيب: فيديو الشرح، وملخص الـPDF كامل جوه الموقع، وتلات امتحانات لكل مادة.</p></header>' +
      '<section class="study-group"><h2 class="study-group-label">قبل ما نبدأ</h2>' +
      '<div class="study-gate">' +
      '<label class="study-gate-label" for="theory-name">اكتب اسمك وندخل على المواد</label>' +
      '<input id="theory-name" class="study-input" autocomplete="off" placeholder="اسمك" value="' + esc(state.draft) + '" />' +
      '<button class="study-btn" type="button" data-action="start"' + (state.draft.trim() ? '' : ' disabled') + '>يلا نبدأ</button>' +
      '</div></section>' +
      '<p class="study-closing">الاسم بيتحفظ على جهازك عشان متكتبهوش كل مرة.</p>' + footer() +
      '</div>';
  }

  function card(s) {
    var left = daysUntil(s.examISO, T);
    return '<button type="button" class="study-card" style="border-right-color:' + s.accent + '" data-action="open-subject" data-id="' + s.id + '">' +
      '<span class="study-cardname">' + esc(s.name) + '</span>' +
      '<span class="study-cardmeta">' + esc(s.exam) + '</span>' +
      '<span class="study-cardmeta study-cardmeta-dim">' + (left >= 0 ? daysLeftLabel(left) : 'الامتحان خلص') + '</span>' +
      '<span class="study-tag' + (s.ready ? ' ok' : '') + '">' + (s.ready ? 'جاهزة' : 'بتتجهز') + '</span>' +
      '</button>';
  }

  function quizRunner(s) {
    var q = s.quiz[state.quizIdx];
    if (!q) return '';
    var total = q.qs.length;
    if (state.finished) {
      var score = q.qs.reduce(function (a, qq, k) { return a + (state.picks[k] === qq.a ? 1 : 0); }, 0);
      var review = q.qs.map(function (qq, k) {
        var right = state.picks[k] === qq.a;
        return '<li class="study-rev ' + (right ? 'is-right' : 'is-wrong') + '">' +
          '<p class="study-rev-q">' + esc(qq.q) + '</p>' +
          '<p class="study-rev-a"><b>' + (right ? 'إجابتك صح' : 'إجابتك غلط') + '</b> — الإجابة الصح: ' + esc(qq.o[qq.a]) + '</p>' +
          (!right && state.picks[k] !== null ? '<p class="study-rev-pick">اللي اخترته: ' + esc(qq.o[state.picks[k]]) + '</p>' : '') +
          '<p class="study-rev-why">' + esc(qq.w) + '</p></li>';
      }).join('');
      var msg = score === total ? 'كله صح — جاهز للامتحان.' : (score >= total - 2 ? 'قريب جدًا، راجع اللي غلط تحته.' : 'راجع التفسيرات تحت، وبعدها أعد الامتحان.');
      return '<div class="study-quizbox">' +
        '<div class="study-score" style="border-color:' + s.accent + '"><p class="study-score-num">' + arNum(score) + ' / ' + arNum(total) + '</p><p class="study-score-txt">' + esc(msg) + '</p></div>' +
        '<ol class="study-review">' + review + '</ol>' +
        '<div class="study-row"><button type="button" class="study-btn" data-action="restart">أعد الامتحان</button>' +
        '<button type="button" class="study-btn study-btn-ghost" data-action="close-quiz">اقفل الامتحان</button></div></div>';
    }
    var cur = q.qs[state.qi];
    var picked = state.picks[state.qi];
    var opts = cur.o.map(function (o, k) {
      var cls = picked === null || picked === undefined ? '' : (k === cur.a ? ' is-right' : (picked === k ? ' is-wrong' : ''));
      return '<button type="button" class="study-opt' + cls + '"' + (picked !== null && picked !== undefined ? ' disabled' : '') +
        ' data-action="answer" data-k="' + k + '">' + esc(o) + '</button>';
    }).join('');
    var why = (picked !== null && picked !== undefined) ? '<div class="study-why"><p class="study-p"><b class="' + (picked === cur.a ? 'study-ok' : 'study-bad') + '">' +
      (picked === cur.a ? 'صح' : 'غلط') + '</b> — ' + esc(cur.w) + '</p>' +
      '<div class="study-row"><button type="button" class="study-btn" data-action="next">' + (state.qi + 1 >= total ? 'شوف الدرجة' : 'اللي بعده') + '</button>' +
      '<button type="button" class="study-btn study-btn-ghost" data-action="close-quiz">اقفل</button></div></div>' : '';
    return '<div class="study-quizbox"><p class="study-meta">سؤال ' + arNum(state.qi + 1) + ' من ' + arNum(total) + '</p>' +
      '<p class="study-q">' + esc(cur.q) + '</p><div class="study-opts">' + opts + '</div>' + why + '</div>';
  }

  function subjectView(s) {
    var left = daysUntil(s.examISO, T);
    var out = '<button type="button" class="study-back" data-action="back">‹ كل المواد</button>' +
      '<h2 class="study-title" style="border-right-color:' + s.accent + '">' + esc(s.name) + '</h2>' +
      '<p class="study-meta">' + esc(s.exam) + ' · ' + (left >= 0 ? daysLeftLabel(left) : 'خلص') + ' · ' + esc(s.lecturer) + '</p>';

    if (!s.ready) {
      return out + '<p class="study-note">المادة دي لسه بتتجهز — مفيش ملخص ولا فيديو ليها لحد الآن، وهتلاقيها هنا أول ما تيجي.</p>';
    }

    var videos = s.videos.map(function (v, k) {
      return '<a class="study-video" href="' + v.url + '" target="_blank" rel="noopener" style="border-right-color:' + s.accent + '">' +
        '<span class="study-video-num">' + arNum(k + 1) + '</span>' +
        '<span class="study-video-name">' + esc(v.name) + '</span>' +
        '<span class="study-video-play" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span></a>';
    }).join('');

    out += '<div class="study-acc' + (state.videosOpen ? ' is-open' : '') + '">' +
      '<button type="button" class="study-acc-head" data-action="toggle-videos" aria-expanded="' + state.videosOpen + '">' +
      '<span class="study-acc-titles"><span class="study-acc-title">فيديو الشرح</span>' +
      '<span class="study-acc-sub">' + arNum(s.videos.length) + ' ' + partsWord(s.videos.length) + ' · شرح كامل من الكتاب بالعامية</span></span>' +
      '<span class="study-acc-chev" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></span></button>' +
      (state.videosOpen ? '<div class="study-acc-body"><div class="study-videos">' + videos + '</div>' +
        '<p class="study-hint">دوس على الجزء وهيتفتح على درايف في تاب جديد. اتفرج بالترتيب.</p></div>' : '') + '</div>';

    if (s.pdf) {
      var pages = pagesOf(s.id).map(function (src, k) {
        return '<figure class="study-page"><img src="' + src + '" alt="صفحة ' + arNum(k + 1) + ' من ملخص ' + esc(s.name) + '" loading="lazy" decoding="async" />' +
          '<figcaption>' + arNum(k + 1) + ' / ' + arNum(s.pdf.pages) + '</figcaption></figure>';
      }).join('');
      out += '<div class="study-acc' + (state.pdfOpen ? ' is-open' : '') + '">' +
        '<button type="button" class="study-acc-head" data-action="toggle-pdf" aria-expanded="' + state.pdfOpen + '">' +
        '<span class="study-acc-titles"><span class="study-acc-title">ملخص المادة (PDF)</span>' +
        '<span class="study-acc-sub">' + arNum(s.pdf.pages) + ' صفحة · يتقرأ جوه الموقع أو تفتحه للطباعة</span></span>' +
        '<span class="study-acc-chev" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></span></button>' +
        (state.pdfOpen ? '<div class="study-acc-body"><a class="study-link" href="' + drive(s.pdf.id) + '" target="_blank" rel="noopener">افتح ملف الـPDF للطباعة</a>' +
          '<p class="study-hint">الصفحات تحت زي ما هي في الملف بالظبط — انزل بالصفحة اللي انت فيها.</p>' +
          '<div class="study-pages">' + pages + '</div></div>' : '') + '</div>';
    }

    if (s.quiz.length) {
      var cards = s.quiz.map(function (qz, k) {
        return '<button type="button" class="study-quizcard' + (state.quizIdx === k ? ' is-on' : '') + '" style="border-right-color:' + s.accent + '" data-action="open-quiz" data-i="' + k + '">' +
          '<span class="study-quizname">' + esc(qz.title) + '</span>' +
          '<span class="study-quizmeta">' + arNum(qz.qs.length) + ' أسئلة</span></button>';
      }).join('');
      out += '<section class="study-group"><h2 class="study-group-label">اختبر نفسك</h2>' +
        '<p class="study-p">تلات امتحانات على المادة كلها، الأسئلة صعبة (مقارنة وتحليل وتطبيق) مش حفظ. كل إجابة ليها تفسير من الكتاب.</p>' +
        '<div class="study-quizgrid">' + cards + '</div>' +
        (state.quizIdx !== null ? quizRunner(s) : '') + '</section>';
    }
    return out;
  }

  function sheet() {
    var up = SUBJECTS.filter(function (s) { return daysUntil(s.examISO, T) >= 0; })
      .sort(function (a, b) { return a.examISO.localeCompare(b.examISO); })[0] || null;
    var tasks = state.tasks[T] || {};
    var taskHtml = DAILY_TASKS.map(function (t, k) {
      var on = !!tasks['t' + k];
      return '<button type="button" class="study-todoitem' + (on ? ' is-on' : '') + '" data-action="toggle-task" data-k="t' + k + '">' + tick(on) + '<span>' + esc(t) + '</span></button>';
    }).join('');
    var sched = SUBJECTS.map(function (s) {
      var on = !!state.done[s.id];
      var left = daysUntil(s.examISO, T);
      return '<button type="button" class="study-schedrow' + (on ? ' is-on' : '') + '" data-action="toggle-done" data-id="' + s.id + '">' + tick(on) +
        '<span class="study-schedname">' + esc(s.name) + '</span>' +
        '<span class="study-schedmeta">' + esc(s.exam) + (left > 0 ? ' · ' + daysLeftLabel(left) : '') + '</span></button>';
    }).join('');
    var doneCount = SUBJECTS.filter(function (s) { return !!state.done[s.id]; }).length;
    var upcoming = up ? (daysUntil(up.examISO, T) === 0 ? 'النهارده امتحان ' + up.name + ' — بالتوفيق' :
      'أقرب امتحان: ' + up.name + ' — ' + up.exam + ' · ' + daysLeftLabel(daysUntil(up.examISO, T))) : 'الامتحانات خلصت كلها — بالتوفيق';

    return '<div class="study-sheet-backdrop' + (state.sheet ? ' is-open' : '') + '" data-action="close-sheet" aria-hidden="true"></div>' +
      '<div class="study-sheet' + (state.sheet ? ' is-open' : '') + '" role="dialog" aria-modal="true" aria-label="المهام والجدول" aria-hidden="' + (!state.sheet) + '">' +
      '<div class="study-sheet-grip" aria-hidden="true"></div>' +
      '<div class="study-sheet-head"><h2 class="study-sheet-title">المهام والجدول</h2>' +
      '<button type="button" class="study-sheet-close" data-action="close-sheet" aria-label="اقفل"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<div class="study-sheet-body"><h3 class="study-sheet-h">مهام اليوم</h3>' +
      '<p class="study-p study-meta">' + esc(upcoming) + '</p>' +
      '<div class="study-todo">' + taskHtml + '</div>' +
      '<p class="study-hint">المهام دي بتتصفّر لوحدها كل يوم.</p>' +
      '<h3 class="study-sheet-h">الجدول</h3><div class="study-sched">' + sched + '</div>' +
      '<p class="study-hint">' + (doneCount === 0 ? 'لسه ما علّمتش على حاجة — دوس على المادة لما تخلصها.' : 'خلصت ' + arNum(doneCount) + ' من ' + arNum(SUBJECTS.length) + '.') + '</p>' +
      '</div></div>';
  }

  function render(keepScroll) {
    var y = window.scrollY;
    var body;
    if (!state.name) {
      body = gate();
    } else {
      var s = state.subject ? subjectById(state.subject) : null;
      body = '<div class="study-surface">' +
        header('ثمانية مواد · من ٣١ ديسمبر لـ ٢١ يناير', 'اختار المادة بالترتيب، وبعدها تلاقي فيديو الشرح وملخص الـPDF كامل وتلات امتحانات عليها.') +
        '<p class="study-hello">أهلاً يا ' + esc(state.name) + '</p>' +
        (s ? '<section class="study-group"><h2 class="study-group-label">المادة</h2>' + subjectView(s) + '</section>'
           : '<section class="study-group"><h2 class="study-group-label">اختار المادة</h2><div class="study-grid">' + SUBJECTS.map(card).join('') + '</div></section>') +
        '<p class="study-closing">المحتوى كله من كتب المقرر: الفيديو والملخص على درايف، والأسئلة متكتوبة من نفس الملخص.</p>' + footer() + '</div>' +
        '<button type="button" class="study-fab" aria-label="المهام والجدول" aria-expanded="' + state.sheet + '" data-action="open-sheet">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h4l2 2 4-4M4 15h4l2 2 4-4M14 8h6M14 16h6"/></svg></button>' +
        sheet();
    }
    app.innerHTML = '<div class="study-root" dir="rtl">' + body + '</div>';
    if (keepScroll) window.scrollTo(0, y);
  }

  document.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'theory-name') {
      state.draft = e.target.value;
      var btn = app.querySelector('[data-action="start"]');
      if (btn) btn.disabled = !state.draft.trim();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target && e.target.id === 'theory-name') {
      e.preventDefault();
      var btn = app.querySelector('[data-action="start"]');
      if (btn && !btn.disabled) btn.click();
    }
  });

  app.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (!el) return;
    var a = el.getAttribute('data-action');
    var s = state.subject ? subjectById(state.subject) : null;

    if (a === 'start') {
      var n = state.draft.trim();
      if (!n) return;
      state.name = n; write(NAME_KEY, n); render();
    } else if (a === 'open-subject') {
      state.subject = el.getAttribute('data-id'); state.quizIdx = null; state.videosOpen = true; state.pdfOpen = false;
      render(); window.scrollTo(0, 0);
    } else if (a === 'back') {
      state.subject = null; state.quizIdx = null; render(); window.scrollTo(0, 0);
    } else if (a === 'toggle-videos') {
      state.videosOpen = !state.videosOpen; render(true);
    } else if (a === 'toggle-pdf') {
      state.pdfOpen = !state.pdfOpen; render(true);
    } else if (a === 'open-quiz') {
      var i = +el.getAttribute('data-i');
      state.quizIdx = state.quizIdx === i ? null : i;
      state.qi = 0; state.picks = []; state.finished = false;
      render(true);
      var box = app.querySelector('.study-quizbox');
      if (box) box.scrollIntoView({ block: 'start', behavior: 'smooth' });
    } else if (a === 'answer') {
      var k = +el.getAttribute('data-k');
      state.picks[state.qi] = k; render(true);
    } else if (a === 'next') {
      var total = s.quiz[state.quizIdx].qs.length;
      if (state.qi + 1 >= total) { state.finished = true; render(true); var sc = app.querySelector('.study-score'); if (sc) sc.scrollIntoView({ block: 'center' }); }
      else { state.qi += 1; render(true); }
    } else if (a === 'restart') {
      state.qi = 0; state.picks = []; state.finished = false; render(true);
    } else if (a === 'close-quiz') {
      state.quizIdx = null; render(true);
    } else if (a === 'open-sheet') {
      state.sheet = true; render(true);
    } else if (a === 'close-sheet') {
      state.sheet = false; render(true);
    } else if (a === 'toggle-task') {
      var key = el.getAttribute('data-k');
      var day = state.tasks[T] || {};
      day[key] = !day[key];
      state.tasks[T] = day; write(TASKS_KEY, state.tasks); render(true);
    } else if (a === 'toggle-done') {
      var id = el.getAttribute('data-id');
      state.done[id] = !state.done[id]; write(DONE_KEY, state.done); render(true);
    }
  });

  render();
})();

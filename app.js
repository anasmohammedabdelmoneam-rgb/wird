/* وِرْد — تطبيق القرآن الكريم الشخصي: قراءة واستماع وتدبّر وحفظ */
(function () {
  "use strict";
  var D = window.EQDATA;
  var API = "https://api.alquran.cloud/v1";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ===== أدوات ===== */
  var store = {
    get: function (k, def) { try { var v = localStorage.getItem("wird_" + k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
    set: function (k, v) { try { localStorage.setItem("wird_" + k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem("wird_" + k); } catch (e) {} }
  };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function toAr(n) { return String(n).replace(/\d/g, function (d) { return "٠١٢٣٤٥٦٧٨٩"[+d]; }); }
  function fmtTime(s) { if (!isFinite(s) || s < 0) s = 0; var m = Math.floor(s / 60), sec = Math.floor(s % 60); return m + ":" + (sec < 10 ? "0" : "") + sec; }
  function toast(msg) {
    var t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(t._tm); t._tm = setTimeout(function () { t.classList.remove("show"); }, 2600);
  }
  function spinner() { return '<div class="spinner" aria-label="جاري التحميل"></div>'; }
  function normalizeWithMap(s) {
    var out = "", map = [], i, c, n;
    for (i = 0; i < s.length; i++) {
      c = s[i];
      if (/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/.test(c)) continue;
      n = c;
      if ("إأآ".indexOf(c) >= 0 || c === "ٱ") n = "ا";
      else if (c === "ى") n = "ي";
      else if (c === "ؤ") n = "و";
      else if (c === "ئ") n = "ي";
      else if (c === "ة") n = "ه";
      else if (c === "ء") continue;
      out += n.toLowerCase(); map.push(i);
    }
    return { str: out, map: map };
  }
  function normalize(s) { return normalizeWithMap(s).str; }
  function surahName(n) { return D.SURAH_NAMES[n - 1] || ""; }
  function ayahWord(c) { return c === 1 ? "آية واحدة" : c <= 10 ? c + " آيات" : c + " آية"; }

  /* ===== روابط الفوتر ===== */
  function buildNav() {
    var links = [["المصحف الشريف", "#/browse"], ["التلاوات", "#/list"], ["بحث وتدبّر", "#/search"], ["الأجزاء", "#/juzz"], ["أسماء الله الحسنى", "#/names"], ["اختبار الحفظ", "#/hifz-test"], ["حاسبة الختمة", "#/khatma"], ["المساعدة", "#/help"]];
    var el = $("#footerLinks");
    if (el) el.innerHTML = links.map(function (l) { return '<a href="' + l[1] + '">' + l[0] + "</a>"; }).join("");
  }

  /* ===== المظهر ===== */
  function applyThemeIcon() {
    var dark = document.documentElement.dataset.theme !== "light";
    $("#themeBtn").innerHTML = dark ? '<i class="fa-solid fa-moon"></i>' : '<i class="fa-solid fa-sun"></i>';
  }
  function toggleTheme() {
    var cur = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = cur; store.set("theme", cur); applyThemeIcon();
  }

  /* ===== الدرج والقائمة الكبيرة ===== */
  function closeDrawer() { var d = $("#drawer"), b = $("#drawerBackdrop"); if (d) d.classList.remove("open"); if (b) b.classList.remove("open"); }
  function toggleDrawer(open) { var d = $("#drawer"), b = $("#drawerBackdrop"); if (d) d.classList.toggle("open", open); if (b) b.classList.toggle("open", open); }

  /* ===== مودال عام ===== */
  function openGeneric(title, html, wide) {
    $("#genericTitle").innerHTML = title; $("#genericBody").innerHTML = html;
    var p = $("#genericOverlay .overlay-panel"); p.style.maxWidth = wide ? "920px" : "";
    $("#genericOverlay").classList.add("open");
  }
  function closeGeneric() { $("#genericOverlay").classList.remove("open"); $("#genericBody").innerHTML = ""; var v = $("#genericBody iframe"); if (v) v.src = ""; }

  /* ===== واجهة البرمجة ===== */
  function api(path) {
    return fetch(API + path).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) { return j.data; });
  }
  var META = null;
  function loadMeta() {
    if (META) return Promise.resolve(META);
    return api("/surah").then(function (d) { META = {}; d.forEach(function (s) { META[s.number] = s; }); return META; }).catch(function () { return null; });
  }
  function typeAr(t) { return t === "Medinan" ? "مدنية" : "مكية"; }
  function refreshMetaSpans() {
    if (!META) return;
    $$("[data-meta]").forEach(function (el) {
      var n = +el.dataset.meta, m = META[n]; if (!m) return;
      el.textContent = ayahWord(D.SURAH_AYAHS[n - 1]) + " • " + typeAr(m.revelationType);
    });
  }
  function stripBasmala(text, surahNum, nInSurah) {
    if (surahNum === 1 || surahNum === 9 || nInSurah !== 1) return text;
    var t = text.replace(/^\uFEFF/, "");
    var B = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ";
    if (t.indexOf(B) === 0) return t.slice(B.length).replace(/^\s+/, "");
    if (t.indexOf("بِسْمِ") === 0) {
      var idx = t.indexOf("ٱلرَّحِيمِ");
      if (idx >= 0 && idx < 45) return t.slice(idx + "ٱلرَّحِيمِ".length).replace(/^\s+/, "");
    }
    return t;
  }
  var BASMALA = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ";

  function normAyah(a, surahNum) {
    return {
      g: a.number, text: a.text, n: a.numberInSurah,
      surahNum: surahNum || (a.surah ? a.surah.number : 0),
      juz: a.juz, page: a.page, hizbQuarter: a.hizbQuarter, sajda: !!a.sajda
    };
  }
  var AYAH_CACHE = {};
  function ayahObj(g) {
    if (AYAH_CACHE[g]) return Promise.resolve(AYAH_CACHE[g]);
    if (RD && RD.all) { var f = RD.all.filter(function (a) { return a.g === g; })[0]; if (f) { AYAH_CACHE[g] = f; return Promise.resolve(f); } }
    return api("/ayah/" + g + "/quran-uthmani").then(function (d) { var o = normAyah(d); AYAH_CACHE[g] = o; return o; });
  }

  /* ===== الحفظ المحلي ===== */
  function getBookmarks() { return store.get("bookmarks", []); }
  function getFavorites() { return store.get("favorites", []); }
  function toggleIn(key, ayah) {
    var list = store.get(key, []), i = -1;
    list.forEach(function (x, idx) { if (x.g === ayah.g) i = idx; });
    if (i >= 0) { list.splice(i, 1); store.set(key, list); return false; }
    list.unshift({ g: ayah.g, s: ayah.surahNum, n: ayah.n, text: ayah.text.slice(0, 90), ts: Date.now() });
    store.set(key, list); return true;
  }
  function hasIn(key, g) { return store.get(key, []).some(function (x) { return x.g === g; }); }
  function saveLast(ayah) { if (ayah) store.set("lastPos", { g: ayah.g, s: ayah.surahNum, n: ayah.n, ts: Date.now() }); }

  /* ===== المشغل الصوتي ===== */
  var audio = new Audio(); audio.preload = "auto";
  var Player = {
    mode: null, readerIdx: store.get("readerIdx", 0), surahNum: null,
    seq: [], seqIdx: 0, repeatLeft: 1, playlist: false, radioList: [], radioIdx: -1, title: ""
  };
  if (Player.readerIdx >= D.READERS.length) Player.readerIdx = 0;
  function ayahReaders() { return D.READERS.map(function (r, i) { return { r: r, i: i }; }).filter(function (x) { return x.r.type === "ayah"; }); }
  function ayahUrl(reader, g, bitrate) { return "https://cdn.islamic.network/quran/audio/" + (bitrate || 128) + "/" + reader.id + "/" + g + ".mp3"; }
  function surahUrl(reader, s) { return "https://cdn.islamic.network/quran/audio-surah/128/" + reader.id + "/" + s + ".mp3"; }
  function surahGlobals(n) {
    var arr = [], start = D.OFFSETS[n - 1] + 1;
    for (var i = 0; i < D.SURAH_AYAHS[n - 1]; i++) arr.push(start + i);
    return arr;
  }
  function syncPlayerUI() {
    $("#playerPlayPause").innerHTML = audio.paused ? '<i class="fa-solid fa-play"></i>' : '<i class="fa-solid fa-pause"></i>';
    var darkBar = Player.mode === "ayah";
    $("#playerRepeat").classList.toggle("hidden", !darkBar);
    $("#playerReader").classList.toggle("hidden", Player.mode === "radio");
    $("#playerProgressWrap").style.visibility = Player.mode === "radio" ? "hidden" : "visible";
  }
  function openBar(title, sub) {
    $("#playerTitle").textContent = title; $("#playerSub").textContent = sub || "";
    $("#playerBar").classList.add("open"); document.body.classList.add("has-player"); syncPlayerUI();
  }
  function closeBar() { stopAll(); $("#playerBar").classList.remove("open"); document.body.classList.remove("has-player"); }
  function stopAll() {
    try { audio.pause(); audio.currentTime = 0; } catch (e) {}
    Player.mode = null; setActiveAyah(null); syncPlayerUI(); syncOptPlayBtn();
  }
  function setSrcPlay(src) {
    audio.src = src; audio.playbackRate = parseFloat($("#playerSpeed").value || "1");
    var p = audio.play();
    if (p && p.catch) p.catch(function () { toast("تعذر تشغيل التلاوة، حاول مرة أخرى"); });
  }
  function playSurah(readerIdx, surahNum, opts) {
    opts = opts || {};
    Player.readerIdx = readerIdx; store.set("readerIdx", readerIdx);
    var reader = D.READERS[readerIdx];
    Player.surahNum = surahNum; Player.playlist = !!opts.playlist;
    if (reader.type === "surah" && !opts.seq) {
      Player.mode = "surah"; Player.seq = []; Player.seqIdx = 0;
      setSrcPlay(surahUrl(reader, surahNum));
      openBar("سورة " + surahName(surahNum), reader.name + " • " + reader.riwaya + (opts.playlist ? " • تشغيل القرآن كاملاً" : ""));
    } else {
      Player.mode = "ayah";
      Player.seq = opts.seq && opts.seq.length ? opts.seq.slice() : surahGlobals(surahNum);
      Player.seqIdx = 0; Player.repeatLeft = repeatTotal();
      setSrcPlay(ayahUrl(reader, Player.seq[0]));
      openBar("سورة " + surahName(surahNum), reader.name + " • " + reader.riwaya + (opts.playlist ? " • تشغيل القرآن كاملاً" : ""));
      setActiveAyah(Player.seq[0]); saveLast({ g: Player.seq[0], surahNum: surahNum, n: Player.seq[0] - D.OFFSETS[surahNum - 1] });
    }
    syncSelects(); syncOptPlayBtn();
  }
  function playSequence(readerIdx, globals, title, sub) {
    if (!globals.length) return;
    Player.readerIdx = readerIdx; store.set("readerIdx", readerIdx);
    Player.mode = "ayah"; Player.seq = globals.slice(); Player.seqIdx = 0; Player.playlist = false;
    Player.repeatLeft = repeatTotal();
    var reader = D.READERS[readerIdx];
    setSrcPlay(ayahUrl(reader, Player.seq[0]));
    openBar(title || "تلاوة", (sub || reader.name)); setActiveAyah(Player.seq[0]); syncSelects(); syncOptPlayBtn();
  }
  function playSingleAyah(readerIdx, g, label) {
    playSequence(readerIdx, [g], label || "تلاوة الآية", D.READERS[readerIdx].name);
  }
  function playRadio(url, name, list, idx) {
    Player.mode = "radio"; Player.radioList = list || []; Player.radioIdx = (typeof idx === "number" ? idx : -1);
    setSrcPlay(url); openBar(name, "إذاعة القرآن الكريم • بث مباشر"); syncPlayerUI();
  }
  function repeatTotal() { var v = parseInt(($("#playerRepeat") || {}).value || "1", 10); return isNaN(v) ? 1 : v; }
  function nextSurahInPlaylist() {
    if (Player.surahNum && Player.surahNum < 114) { playSurah(Player.readerIdx, Player.surahNum + 1, { playlist: Player.playlist }); return true; }
    return false;
  }
  audio.addEventListener("ended", function () {
    if (Player.mode === "ayah") {
      var total = repeatTotal();
      if (total === 0 || Player.repeatLeft > 1) {
        if (total !== 0) Player.repeatLeft--;
        try { audio.currentTime = 0; audio.play(); } catch (e) {}
        return;
      }
      if (Player.seqIdx + 1 < Player.seq.length) {
        Player.seqIdx++; Player.repeatLeft = repeatTotal();
        setSrcPlay(ayahUrl(D.READERS[Player.readerIdx], Player.seq[Player.seqIdx]));
        setActiveAyah(Player.seq[Player.seqIdx]);
        var a = ayahObj(Player.seq[Player.seqIdx]); a.then(function (o) { saveLast(o); });
        return;
      }
      setActiveAyah(null);
      if (Player.playlist && nextSurahInPlaylist()) return;
      Player.mode = null; syncPlayerUI(); syncOptPlayBtn();
    } else if (Player.mode === "surah") {
      if (Player.playlist && nextSurahInPlaylist()) return;
      Player.mode = null; syncPlayerUI(); syncOptPlayBtn();
    } else { Player.mode = null; syncPlayerUI(); }
  });
  audio.addEventListener("error", function () {
    if (Player.mode !== "ayah" || !Player.seq.length) return;
    Player._errSkip = (Player._errSkip || 0) + 1;
    if (Player._errSkip > 5) { Player._errSkip = 0; return; }
    if (Player.seqIdx + 1 < Player.seq.length) {
      Player.seqIdx++; Player.repeatLeft = repeatTotal();
      setSrcPlay(ayahUrl(D.READERS[Player.readerIdx], Player.seq[Player.seqIdx]));
      setActiveAyah(Player.seq[Player.seqIdx]);
    }
  });
  audio.addEventListener("timeupdate", function () {
    var d = audio.duration || 0, c = audio.currentTime || 0;
    $("#playerCur").textContent = fmtTime(c); $("#playerDur").textContent = Player.mode === "radio" ? "بث مباشر" : fmtTime(d);
    if (d > 0) $("#playerProgress").value = (c / d * 100).toFixed(1);
  });
  audio.addEventListener("play", function () { Player._errSkip = 0; syncPlayerUI(); syncOptPlayBtn(); });
  audio.addEventListener("pause", function () { syncPlayerUI(); syncOptPlayBtn(); });
  function togglePlayPause() {
    if (!Player.mode) { var g = (RD && RD.all && RD.all[0]) ? RD.all[0].g : 1; playSurah(Player.readerIdx, RD && RD.surahNum ? RD.surahNum : 1, RD && RD.seq ? { seq: RD.seq } : {}); return; }
    if (audio.paused) audio.play().catch(function () {}); else audio.pause();
  }
  function playerNext() {
    if (Player.mode === "ayah" && Player.seqIdx + 1 < Player.seq.length) { Player.seqIdx++; Player.repeatLeft = repeatTotal(); setSrcPlay(ayahUrl(D.READERS[Player.readerIdx], Player.seq[Player.seqIdx])); setActiveAyah(Player.seq[Player.seqIdx]); }
    else if (Player.mode === "radio" && Player.radioList.length) { var n = (Player.radioIdx + 1) % Player.radioList.length; playRadio(Player.radioList[n].url, Player.radioList[n].name, Player.radioList, n); }
    else if (Player.surahNum && Player.surahNum < 114) playSurah(Player.readerIdx, Player.surahNum + 1, { playlist: Player.playlist });
  }
  function playerPrev() {
    if (Player.mode === "ayah" && Player.seqIdx > 0) { Player.seqIdx--; Player.repeatLeft = repeatTotal(); setSrcPlay(ayahUrl(D.READERS[Player.readerIdx], Player.seq[Player.seqIdx])); setActiveAyah(Player.seq[Player.seqIdx]); }
    else if (Player.mode === "radio" && Player.radioList.length) { var n = (Player.radioIdx - 1 + Player.radioList.length) % Player.radioList.length; playRadio(Player.radioList[n].url, Player.radioList[n].name, Player.radioList, n); }
    else if (Player.surahNum && Player.surahNum > 1) playSurah(Player.readerIdx, Player.surahNum - 1, { playlist: Player.playlist });
  }
  function setActiveAyah(g) {
    $$(".ayah.playing, .ayah-card.playing").forEach(function (el) { el.classList.remove("playing"); });
    if (!g) return;
    var els = $$('[data-g="' + g + '"]');
    els.forEach(function (el) { el.classList.add("playing"); });
    if (els.length && Player.mode === "ayah" && !audio.paused) {
      try { els[0].scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) {}
    }
  }
  function syncSelects() {
    var r = String(Player.readerIdx);
    ["#playerReader", "#optReader", "#carReader"].forEach(function (id) { var el = $(id); if (el && el.value !== r) el.value = r; });
    var sp = $("#playerSpeed").value;
    var os = $("#optSpeed"); if (os) os.value = sp;
    var orp = $("#optRepeat"), prp = $("#playerRepeat"); if (orp && prp) orp.value = prp.value;
  }
  function syncOptPlayBtn() {
    var b = $("#optPlay"); if (!b) return;
    var active = Player.mode && Player.surahNum === (RD && RD.surahNum);
    b.innerHTML = active && !audio.paused ? '<i class="fa-solid fa-pause"></i> إيقاف مؤقت' : '<i class="fa-solid fa-play"></i> تشغيل';
  }

  /* ===== عرض القراءة ===== */
  var RD = null;
  function surahBox(surahNum) { return '<div class="surah-title-box">﴿ سورة ' + esc(surahName(surahNum)) + " ﴾</div>"; }
  function mushafHTML(ayahs) {
    var html = "", lastSurah = null, lastJuz = null;
    ayahs.forEach(function (a) {
      if (a.surahNum !== lastSurah) {
        html += surahBox(a.surahNum);
        if (a.surahNum !== 1 && a.surahNum !== 9) html += '<div class="basmala">' + BASMALA + "</div>";
        lastSurah = a.surahNum;
      }
      if (a.juz && a.juz !== lastJuz) { html += '<div><span class="juz-marker">الجزء ' + D.JUZ_NAMES[a.juz - 1] + "</span></div>"; lastJuz = a.juz; }
      var txt = a.n === 1 ? stripBasmala(a.text, a.surahNum, 1) : a.text.replace(/^\uFEFF/, "");
      var sajda = a.sajda ? ' <span class="sajda-mark">۩</span>' : "";
      html += '<span class="ayah" data-g="' + a.g + '" data-s="' + a.surahNum + '" data-n="' + a.n + '" title="سورة ' + esc(surahName(a.surahNum)) + " – الآية " + a.n + '">' + esc(txt) + ' <span class="ayah-end">﴿' + toAr(a.n) + "﴾" + sajda + "</span></span> ";
    });
    return html;
  }
  function listHTML(ayahs) {
    return '<div class="ayah-list-mode">' + ayahs.map(function (a) {
      var txt = a.n === 1 ? stripBasmala(a.text, a.surahNum, 1) : a.text.replace(/^\uFEFF/, "");
      return '<article class="ayah-card" data-g="' + a.g + '" data-s="' + a.surahNum + '" data-n="' + a.n + '">' +
        '<div class="a-text">' + esc(txt) + ' <span class="ayah-end">﴿' + toAr(a.n) + "﴾</span></div>" +
        '<div class="a-ref"><span class="chip"><i class="fa-solid fa-book-quran"></i> سورة ' + esc(surahName(a.surahNum)) + " – الآية " + toAr(a.n) + "</span>" +
        (a.juz ? '<span class="chip">الجزء ' + D.JUZ_NAMES[a.juz - 1] + "</span>" : "") +
        (a.page ? '<span class="chip">صفحة ' + toAr(a.page) + "</span>" : "") +
        '<span style="flex:1"></span><button type="button" class="btn btn--secondary btn--sm" data-act="playOne" data-g="' + a.g + '"><i class="fa-solid fa-play"></i> استماع</button></div></article>';
    }).join("") + "</div>";
  }
  function filteredAyahs() {
    if (!RD) return [];
    return RD.all.filter(function (a) { return !RD.surahNum || a.surahNum !== RD.surahNum || (a.n >= RD.from && a.n <= RD.to); });
  }
  function applyReading() {
    var body = $("#readingBody"); if (!body || !RD) return;
    var list = filteredAyahs();
    RD.seq = list.map(function (a) { return a.g; });
    body.innerHTML = RD.mode === "list" ? listHTML(list) : '<div class="mushaf">' + mushafHTML(list) + "</div>";
    $$(".ayah").forEach(function (el) { if (hasIn("bookmarks", +el.dataset.g)) el.classList.add("ayah-bookmarked"); });
    var pend = null;
    try { pend = sessionStorage.getItem("wird_pending_ayah"); } catch (e) {}
    if (pend) {
      try { sessionStorage.removeItem("wird_pending_ayah"); } catch (e) {}
      var g = +pend, target = list.filter(function (a) { return a.g === g; })[0];
      if (target) { setTimeout(function () { openAyahPopup(target); }, 350); }
    }
    syncOptPlayBtn();
    updateWakeStatus();
  }
  function optionsHTML() {
    var readerOpts = D.READERS.map(function (r, i) { return '<option value="' + i + '"' + (i === Player.readerIdx ? " selected" : "") + ">" + esc(r.name) + "</option>"; }).join("");
    var range = "";
    if (RD && RD.surahNum) {
      var cnt = D.SURAH_AYAHS[RD.surahNum - 1];
      var fromOpts = "", toOpts = "";
      for (var i = 1; i <= cnt; i++) { fromOpts += '<option value="' + i + '">' + toAr(i) + "</option>"; toOpts += '<option value="' + i + '"' + (i === cnt ? " selected" : "") + ">" + toAr(i) + "</option>"; }
      range = '<div class="ctrl-group"><label class="field-label" for="rangeFrom">النطاق — من آية</label><select class="select" id="rangeFrom">' + fromOpts + '</select></div>' +
        '<div class="ctrl-group"><label class="field-label" for="rangeTo">إلى آية</label><select class="select" id="rangeTo">' + toOpts + "</select></div>";
    }
    return '<div class="card options-panel" id="optionsPanel">' +
      '<div class="flex items-center justify-between"><strong><i class="fa-solid fa-sliders" style="color:var(--accent)"></i> خيارات القراءة والتحكم</strong>' +
      '<button type="button" class="icon-btn" data-act="toggle-options" aria-label="طي الخيارات"><i class="fa-solid fa-chevron-up"></i></button></div>' +
      '<div id="optionsBody">' +
      '<div class="read-actions-grid">' +
      '<button type="button" class="btn btn--secondary" data-act="surah-info"><i class="fa-solid fa-circle-info"></i> معلومات السورة</button>' +
      '<button type="button" class="btn btn--secondary" data-act="fullscreen"><i class="fa-solid fa-expand"></i> ملء الشاشة</button>' +
      '<button type="button" class="btn btn--secondary" data-act="save-position"><i class="fa-solid fa-bookmark"></i> حفظ موضعي</button>' +
      '<button type="button" class="btn btn--secondary" data-act="toggle-theme2"><i class="fa-solid fa-circle-half-stroke"></i> العرض الليلي / النهاري</button>' +
      '<button type="button" class="btn btn--primary" id="optPlay" data-act="opt-play"><i class="fa-solid fa-play"></i> تشغيل</button>' +
      "</div>" +
      '<div class="read-controls-row">' + range +
      '<div class="ctrl-group"><label class="field-label">حجم الخط</label><div class="seg"><button type="button" data-act="font-dec" aria-label="تصغير الخط">أ−</button><button type="button" data-act="font-inc" aria-label="تكبير الخط">أ+</button></div></div>' +
      '<div class="ctrl-group"><label class="field-label">طريقة العرض</label><div class="seg"><button type="button" data-act="mode-mushaf" id="segMushaf">متصل</button><button type="button" data-act="mode-list" id="segList">آيات منفصلة</button></div></div>' +
      '<div class="ctrl-group"><label class="field-label" for="optReader">القارئ</label><select class="select" id="optReader" style="max-width:220px">' + readerOpts + "</select></div>" +
      '<div class="ctrl-group"><label class="field-label" for="optSpeed">سرعة التلاوة</label><select class="select" id="optSpeed"><option value="0.75">0.75×</option><option value="1">1× (الافتراضي)</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option></select></div>' +
      '<div class="ctrl-group"><label class="field-label" for="optRepeat">تكرار الآية</label><select class="select" id="optRepeat"><option value="1">1 مرة</option><option value="3">3 مرات</option><option value="5">5 مرات</option><option value="7">7 مرات</option><option value="10">10 مرات</option><option value="0">∞ لا نهائي</option></select></div>' +
      '<label class="flex items-center gap-2 text-sm" style="cursor:pointer"><input type="checkbox" id="pauseOnOpen"' + (store.get("pauseOnOpen", false) ? " checked" : "") + ' style="accent-color:var(--accent);width:17px;height:17px"> وضع الحفظ: إيقاف التلاوة عند فتح الآية</label>' +
      '<label class="flex items-center gap-2 text-sm" style="cursor:pointer"><input type="checkbox" id="keepAwakeToggle"' + (store.get("keepAwake", true) ? " checked" : "") + ' style="accent-color:var(--accent);width:17px;height:17px"> إبقاء الشاشة مضيئة (منع الإعتام والإغلاق التلقائي)</label>' +
      '<div class="text-xs text-muted" id="wakeStatus" style="flex-basis:100%"></div>' +
      '<div id="wakeStatus" class="text-sm text-muted" style="flex-basis:100%">حالة الشاشة: …</div>' +
      "</div></div></div>";
  }
  function syncModeSeg() {
    var m = $("#segMushaf"), l = $("#segList"); if (!m) return;
    m.classList.toggle("active", RD.mode !== "list"); l.classList.toggle("active", RD.mode === "list");
    var os = $("#optSpeed"); if (os) os.value = $("#playerSpeed").value;
  }
  function setFontSize(delta) {
    var cur = parseFloat(store.get("qfs", 1.9));
    var nv = Math.min(3, Math.max(1.3, Math.round((cur + delta) * 100) / 100));
    store.set("qfs", nv); document.documentElement.style.setProperty("--qfs", nv + "rem");
    toast("حجم خط المصحف: " + nv.toFixed(2) + "rem");
  }
  function readingShellHTML(headHTML, descHTML, footHTML) {
    return headHTML + '<p class="text-muted text-center" style="max-width:820px;margin-inline:auto">' + descHTML + "</p>" +
      '<div id="optionsWrap"></div><div id="readingBody">' + spinner() + "</div>" + (footHTML || "");
  }

  /* ===== نافذة الآية ===== */
  var POP = null;
  function openAyahPopup(ayah) {
    if (!ayah) return;
    POP = ayah; AYAH_CACHE[ayah.g] = ayah; saveLast(ayah);
    if (store.get("pauseOnOpen", false) && !audio.paused) audio.pause();
    var title = "سورة " + surahName(ayah.surahNum) + " – الآية " + ayah.n;
    $("#overlayTitle").innerHTML = esc(title) + (ayah.sajda ? ' <span class="chip" style="color:var(--gold);border-color:var(--gold)"><i class="fa-solid fa-star"></i> سجدة تلاوة</span>' : "");
    renderPopupActions();
    var txt = ayah.n === 1 ? stripBasmala(ayah.text, ayah.surahNum, 1) : ayah.text.replace(/^\uFEFF/, "");
    $("#ayahOverlayBody").innerHTML =
      '<div class="popup-ayah-text">' + esc(txt) + "</div>" +
      '<div class="tabs" role="tablist">' +
      '<button type="button" class="tab-btn active" data-act="tab" data-tab="tafsir">التفسير</button>' +
      '<button type="button" class="tab-btn" data-act="tab" data-tab="audio">التلاوة</button>' +
      '<button type="button" class="tab-btn" data-act="tab" data-tab="info">معلومات الآية</button></div>' +
      '<div id="popPanel"></div>';
    $("#ayahOverlay").classList.add("open");
    showPopTab("tafsir");
  }
  function renderPopupActions() {
    if (!POP) return;
    var bm = hasIn("bookmarks", POP.g), fv = hasIn("favorites", POP.g);
    $("#overlayTopActions").innerHTML =
      '<button type="button" class="btn btn--sm popup-btn-bookmark' + (bm ? " is-on" : "") + '" data-act="pop-bookmark"><i class="fa-solid fa-bookmark"></i> ' + (bm ? "محفوظة" : "حفظ الموضع") + "</button>" +
      '<button type="button" class="btn btn--sm popup-btn-favorite' + (fv ? " is-on" : "") + '" data-act="pop-favorite"><i class="fa-solid fa-star"></i> ' + (fv ? "في المفضلة" : "المفضلة") + "</button>" +
      '<button type="button" class="btn btn--secondary btn--sm" data-act="pop-copy"><i class="fa-solid fa-copy"></i> نسخ</button>' +
      '<button type="button" class="btn btn--secondary btn--sm" data-act="pop-share"><i class="fa-solid fa-share-nodes"></i> مشاركة</button>' +
      '<button type="button" class="btn btn--primary btn--sm" data-act="pop-play"><i class="fa-solid fa-play"></i> استماع الآية</button>';
  }
  function showPopTab(tab) {
    $$("#ayahOverlayBody .tab-btn").forEach(function (b) { b.classList.toggle("active", b.dataset.tab === tab); });
    var panel = $("#popPanel"); if (!panel || !POP) return;
    if (tab === "tafsir") {
      panel.innerHTML = '<div class="filter-bar"><select class="select" id="tafsirEdition" style="flex:0 0 220px"><option value="ar.muyassar">التفسير الميسر</option><option value="ar.jalalayn">تفسير الجلالين</option></select></div><div id="tafsirText">' + spinner() + "</div>";
      loadTafsir($("#tafsirEdition").value);
    } else if (tab === "audio") {
      var rows = ayahReaders().map(function (x) {
        return '<div class="reader-row"><span class="reader-avatar" style="width:40px;height:40px;min-width:40px;font-size:1rem">' + esc(x.r.name.trim()[0]) + '</span><span class="r-name">' + esc(x.r.name) + '<div class="text-xs text-muted">' + esc(x.r.riwaya) + '</div></span><button type="button" class="btn btn--primary btn--sm" data-act="pop-play-reader" data-r="' + x.i + '"><i class="fa-solid fa-play"></i> تشغيل</button></div>';
      }).join("");
      panel.innerHTML = '<p class="text-sm text-muted mb-3">استمع إلى هذه الآية بصوت ' + ayahReaders().length + ' من القراء:</p>' + rows;
    } else {
      var a = POP;
      var hizb = a.hizbQuarter ? Math.ceil(a.hizbQuarter / 4) : "—";
      panel.innerHTML = '<div class="meta-grid">' +
        metaItem("السورة", "سورة " + surahName(a.surahNum) + " (" + toAr(a.surahNum) + ")") +
        metaItem("رقم الآية", toAr(a.n)) +
        metaItem("الجزء", a.juz ? D.JUZ_NAMES[a.juz - 1] : "—") +
        metaItem("الحزب", hizb === "—" ? "—" : "الحزب " + toAr(hizb)) +
        metaItem("الربع", a.hizbQuarter ? toAr(a.hizbQuarter) : "—") +
        metaItem("الصفحة", a.page ? toAr(a.page) : "—") +
        metaItem("رقم الآية في المصحف", toAr(a.g)) +
        metaItem("سجدة تلاوة", a.sajda ? "نعم — يُسن السجود" : "لا") +
        "</div>" +
        '<p class="text-sm text-muted mt-4">اضغط على «حفظ الموضع» لحفظ مكان الوقوف والعودة إليه لاحقاً من «حسابي». اضغط «المفضلة» لإضافتها إلى قائمة آياتك المفضلة.</p>';
    }
  }
  function metaItem(l, v) { return '<div class="meta-item"><div class="m-label">' + l + '</div><div class="m-value">' + v + "</div></div>"; }
  function loadTafsir(edition) {
    var el = $("#tafsirText"); if (!el || !POP) return;
    el.innerHTML = spinner();
    api("/ayah/" + POP.g + "/" + edition).then(function (d) {
      if ($("#tafsirText") === el) el.innerHTML = '<div class="tafsir-text">' + esc(d.text) + '</div><p class="text-xs text-muted mt-3">المصدر: ' + esc(d.edition.name) + "</p>";
    }).catch(function () { if ($("#tafsirText") === el) el.innerHTML = '<div class="empty-box">تعذر تحميل التفسير حالياً.</div>'; });
  }
  function ayahShareText(a) {
    var txt = a.n === 1 ? stripBasmala(a.text, a.surahNum, 1) : a.text.replace(/^\uFEFF/, "");
    return "﴿" + txt + "﴾\n[سورة " + surahName(a.surahNum) + ": آية " + a.n + "]";
  }
  function closeAyah() { $("#ayahOverlay").classList.remove("open"); POP = null; }

  /* ===== مكونات مشتركة ===== */
  function surahCard(n, compact) {
    return '<a class="surah-card" href="#/read-' + n + '"><span class="num-badge"><span>' + toAr(n) + '</span></span>' +
      '<span style="flex:1;min-width:0"><span class="s-name">سورة ' + esc(surahName(n)) + '</span>' +
      '<div class="s-meta" data-meta="' + n + '">' + ayahWord(D.SURAH_AYAHS[n - 1]) + "</div></span>" +
      '<i class="fa-solid fa-chevron-left text-muted text-sm"></i></a>';
  }
  function toolCard(icon, title, sub, href, gold) {
    return '<a class="tool-card" href="' + href + '"><span class="tool-ico' + (gold ? " gold" : "") + '"><i class="fa-solid ' + icon + '"></i></span><span><div class="t-title">' + title + '</div><div class="t-sub">' + sub + "</div></span></a>";
  }
  function pageHead(icon, title, desc) {
    return '<div class="page-head"><h1><i class="fa-solid ' + icon + '"></i> ' + title + '</h1><p>' + desc + "</p></div>";
  }
  function videoCards(list) {
    return '<div class="video-grid">' + list.map(function (v) {
      return '<article class="video-card" data-act="video" data-id="' + v.id + '" data-title="' + esc(v.title) + '"><img loading="lazy" src="https://i.ytimg.com/vi/' + v.id + '/hqdefault.jpg" alt="' + esc(v.title) + '"><div class="v-title">' + esc(v.title) + "</div></article>";
    }).join("") + "</div>";
  }
  var routeToken = 0;

  /* ===== الصفحات ===== */
  function viewHome() {
    document.title = "وِرْد | رفيقك اليومي مع كتاب الله";
    var last = store.get("lastPos", null);
    var continueHTML = last && last.s ? '<div class="card mt-4" style="display:flex;gap:1rem;align-items:center;flex-wrap:wrap;border-inline-start:5px solid var(--accent)"><span class="tool-ico"><i class="fa-solid fa-bookmark"></i></span><div style="flex:1;min-width:200px"><div class="fw-bold">متابعة القراءة</div><div class="text-sm text-muted">آخر موضع وقوف: سورة ' + esc(surahName(last.s)) + " – الآية " + toAr(last.n) + '</div></div><button type="button" class="btn btn--primary" data-act="continue-reading" data-g="' + last.g + '" data-s="' + last.s + '">متابعة القراءة</button></div>' : "";
    var surahCards = "";
    for (var i = 1; i <= 114; i++) surahCards += surahCard(i);
    var lastDaily = store.get("dailyAyah", null);
    var today = new Date().toDateString();
    var dailyInner = lastDaily && lastDaily.date === today
      ? dailyHTML(lastDaily)
      : '<div class="reminder-box__text">جاري تحميل آية اليوم…</div>';
    $("#app").innerHTML =
      '<section class="hero">' +
      "<h1>وِرْدُكَ اليومي من كتاب الله</h1><p>اقرأ واستمع وتدبّر القرآن الكريم كاملاً بالرسم العثماني، بتلاوات نخبة من القرّاء وتفسيرٍ ميسّر — بهدوءٍ تام وبلا أي إعلانات.</p>" +
      '<form class="hero-search" id="heroSearch"><input class="input" name="q" type="search" placeholder="ابحث في آيات الذكر الحكيم… مثال: الصبر" aria-label="بحث في القرآن"><button class="btn btn--primary" type="submit"><i class="fa-solid fa-magnifying-glass"></i> بحث</button></form>' +
      '<div class="hero-btns"><a class="btn btn--primary" href="#/browse"><i class="fa-solid fa-book-open"></i> ابدأ القراءة</a><a class="btn btn--secondary" href="#/list"><i class="fa-solid fa-headphones"></i> اختر صوتاً للتلاوة</a><a class="btn btn--secondary" href="#/help"><i class="fa-regular fa-circle-question"></i> مساعدة</a></div>' +
      "</section>" +
      '<div class="reminder-box mt-4" id="dailyBox"><i class="fa-solid fa-heart reminder-box__icon"></i><div style="flex:1" id="dailyInner">' + dailyInner + "</div></div>" +
      continueHTML +
      '<section class="mt-8"><h2 class="section-title"><i class="fa-solid fa-book-quran"></i> سور المصحف الشريف</h2>' +
      '<div class="filter-bar"><input class="input" type="search" data-filter="home-surahs" placeholder="ابحث عن سورة بالاسم أو الرقم…"></div>' +
      '<div class="surah-grid" id="homeSurahGrid">' + surahCards + "</div>" +
      '<div class="empty-box hidden" id="homeSurahEmpty">لا توجد نتائج مطابقة.</div></section>' +
      '<section class="mt-8"><h2 class="section-title"><i class="fa-solid fa-book-open-reader"></i> من أبواب المصحف</h2><div class="tool-grid">' +
      toolCard("fa-book-quran", "السور", "114 سورة", "#/browse") + toolCard("fa-file-lines", "الصفحات", "604 صفحة", "#/qpages") + toolCard("fa-layer-group", "الأجزاء", "30 جزء", "#/juzz") + toolCard("fa-bookmark", "الأحزاب", "60 حزب", "#/hizb") +
      '</div></section>' +
      '<section class="mt-8"><h2 class="section-title"><i class="fa-solid fa-headphones"></i> التلاوة والمشاهدة</h2><div class="tool-grid">' +
      toolCard("fa-microphone-lines", "القراء", "قراء متميزون", "#/list") + toolCard("fa-radio", "البث المباشر", "إذاعة القرآن الكريم", "#/live") + toolCard("fa-bookmark", "محفوظاتي", "علاماتي ومواضعي", "#/auth") + toolCard("fa-car", "وضع القيادة", "واجهة مناسبة للقيادة", "#/car") +
      '</div></section>' +
      '<section class="mt-8"><h2 class="section-title"><i class="fa-solid fa-toolbox"></i> أدواتٌ تُعينك على وِرْدك</h2><div class="tool-grid">' +
      toolCard("fa-magnifying-glass", "البحث", "ابحث في القرآن", "#/search") +
      toolCard("fa-lightbulb", "المواضيع", "مواضيع قرآنية", "#/topics") +
      toolCard("fa-circle-question", "الاختبار", "اختبر معلوماتك", "#/quiz") +
      toolCard("fa-star", "أسماء الله", "99 اسم", "#/names", true) +
      toolCard("fa-calculator", "حاسبة الختمة", "خطة ختم القرآن", "#/khatma") +
      toolCard("fa-brain", "خطة الحفظ", "حاسبة الحفظ", "#/khatma") +
      toolCard("fa-radio", "إذاعة القرآن الكريم", "قنوات مباشرة", "#/live") +
      toolCard("fa-mobile-screen", "التطبيق", "تثبيت التطبيق", "#/apps") +
      toolCard("fa-clipboard-check", "اختبار الحفظ", "تسميع ومقارنة", "#/hifz-test") +
      toolCard("fa-hand-holding-heart", "دعاء ختم القرآن", "محتوى مختصر", "#/khatma", true) +
      toolCard("fa-regular fa-circle-question", "مساعدة", "الأسئلة الشائعة", "#/help") +
      toolCard("fa-child-reaching", "تعليم الأطفال", "للأطفال والناشئة", "#/kids") +
      '</div></section>' +
      '<section class="mt-8"><h2 class="section-title"><i class="fa-solid fa-heart"></i> آياتٌ تسكن القلب</h2><div class="tool-grid">' + toolCard("fa-star", "آية الكرسي", "أعظم آية في كتاب الله", "#/ayah-1", true) + toolCard("fa-heart", "آيات السكينة", "طمأنينةٌ للقلوب المضطربة", "#/ayah-4") + toolCard("fa-hands-praying", "أدعية قرآنية", "من أدعية القرآن الخالدة", "#/ayah-5") + "</div></section>" +
      '<section class="mt-8"><h2 class="section-title"><i class="fa-solid fa-bookmark"></i> محفوظاتي</h2><div class="tool-grid">' +
      toolCard("fa-bookmark", "محفوظاتي", "علاماتي ومواضع وقوفي", "#/auth") + toolCard("fa-star", "المفضلة", "آياتي المحبوبة", "#/auth", true) +
      "</div></section>";
    loadMeta().then(refreshMetaSpans);
    if (!(lastDaily && lastDaily.date === today)) {
      var refs = [[2, 255], [2, 286], [13, 28], [94, 5], [2, 152], [40, 60], [36, 58], [3, 139], [65, 3], [8, 46]];
      var seed = 0; var ds = new Date(); seed = ds.getFullYear() * 372 + (ds.getMonth() + 1) * 31 + ds.getDate();
      var r = refs[seed % refs.length];
      ayahObj(D.globalNum(r[0], r[1])).then(function (a) {
        var data = { date: today, g: a.g, s: a.surahNum, n: a.n, text: a.text };
        store.set("dailyAyah", data);
        var el = $("#dailyInner"); if (el) el.innerHTML = dailyHTML(data);
      }).catch(function () { var el = $("#dailyInner"); if (el) el.innerHTML = '<div class="reminder-box__text">تعذر تحميل آية اليوم.</div>'; });
    }
  }
  function dailyHTML(d) {
    return '<p class="reminder-box__title">آية اليوم</p><p class="reminder-box__ayah">﴿' + esc(stripBasmala(d.text, d.s, d.n)) + "﴾</p>" +
      '<p class="reminder-box__text text-sm">سورة ' + esc(surahName(d.s)) + " – الآية " + toAr(d.n) + ' <button type="button" class="btn btn--secondary btn--sm" data-act="continue-reading" data-g="' + d.g + '" data-s="' + d.s + '"><i class="fa-solid fa-play"></i> استمع واطّلع على التفسير</button></p>';
  }

  function viewBrowse() {
    document.title = "سور المصحف الشريف";
    var cards = "";
    for (var i = 1; i <= 114; i++) cards += surahCard(i);
    $("#app").innerHTML = pageHead("fa-list", "سور المصحف الشريف", "قراءة وتصفح سور القرآن الكريم كاملاً، اختر السورة للبدء بالقراءة والاستماع") +
      '<form class="filter-bar" id="gotoForm"><input class="input" id="browseFilter" type="search" data-filter="browse" placeholder="ابحث باسم السورة أو رقمها…"><input class="input" id="gotoNum" type="number" min="1" max="114" placeholder="رقم السورة" style="flex:0 0 140px" aria-label="الذهاب إلى سورة برقمها"><button class="btn btn--primary" type="submit">اذهب</button></form>' +
      '<div class="surah-grid" id="browseGrid">' + cards + '</div><div class="empty-box hidden mt-4" id="browseEmpty">لا توجد نتائج مطابقة.</div>';
    loadMeta().then(refreshMetaSpans);
  }

  function readingHead(titleHTML, descHTML) {
    return '<div class="page-head"><h1>' + titleHTML + "</h1></div>" + '<p class="text-muted text-center" style="max-width:840px;margin-inline:auto">' + descHTML + "</p>";
  }
  function prevNextHTML(prev, next) {
    return '<div class="prev-next">' + (next ? '<a class="btn btn--primary" href="' + next.href + '"><i class="fa-solid fa-forward-step"></i> ' + next.label + "</a>" : "<span></span>") +
      (prev ? '<a class="btn btn--secondary" href="' + prev.href + '">' + prev.label + ' <i class="fa-solid fa-backward-step"></i></a>' : "") + "</div>";
  }

  function viewReadSurah(n) {
    if (!(n >= 1 && n <= 114)) { location.hash = "#/browse"; return; }
    var my = ++routeToken;
    var name = surahName(n), cnt = D.SURAH_AYAHS[n - 1];
    document.title = "سورة " + name + " | وِرْد";
    $("#app").innerHTML = readingShellHTML(
      '<div class="page-head" style="padding-top:1.2rem"><h1 id="readTitle">سورة ' + esc(name) + '</h1></div>',
      '<span id="readDesc">جاري تحميل سورة ' + esc(name) + "…</span>",
      prevNextHTML(n > 1 ? { href: "#/read-" + (n - 1), label: "السورة السابقة: " + surahName(n - 1) } : null, n < 114 ? { href: "#/read-" + (n + 1), label: "السورة التالية: " + surahName(n + 1) } : null)
    );
    api("/surah/" + n + "/quran-uthmani").then(function (d) {
      if (my !== routeToken) return;
      var t = $("#readTitle"); if (t) t.innerHTML = "سورة " + esc(name) + ' <span class="text-muted" style="font-size:.55em">(' + esc(d.englishName) + ")</span>";
      var desc = $("#readDesc");
      if (desc) desc.innerHTML = "قراءة سورة " + esc(name) + " <b>من الآية 1 إلى الآية " + cnt + "</b> بالخط العثماني - نسخة المدينة المنورة برواية حفص عن عاصم، اضغط على الآية للوصول إلى تفاصيل الآية من تفسير والاستماع إلى التلاوة بصوت " + ayahReaders().length + " قارئ للقرآن الكريم.";
      RD = { kind: "surah", surahNum: n, englishName: d.englishName, revelationType: d.revelationType, all: d.ayahs.map(function (a) { return normAyah(a, n); }), from: 1, to: cnt, mode: store.get("readMode", "mushaf") };
      RD.all.forEach(function (a) { AYAH_CACHE[a.g] = a; });
      $("#optionsWrap").innerHTML = optionsHTML(); syncModeSeg();
      var os = $("#optSpeed"); if (os) os.value = $("#playerSpeed").value;
      applyReading();
    }).catch(function () { if (my === routeToken) $("#readingBody").innerHTML = '<div class="empty-box">تعذر تحميل السورة. تحقق من اتصالك ثم حدّث الصفحة.</div>'; });
  }

  function viewRange(kind, num) {
    var my = ++routeToken;
    var title, enHref, makePath;
    if (kind === "jaz") { title = "الجزء " + D.JUZ_NAMES[num - 1]; document.title = title + " | وِرْد"; makePath = "/juz/" + num + "/quran-uthmani"; }
    else if (kind === "page") { title = "الصفحة " + toAr(num); document.title = title + " | وِرْد"; makePath = "/page/" + num + "/quran-uthmani"; }
    else { title = "الحزب " + toAr(num); document.title = title + " | وِرْد"; makePath = null; }
    var head = '<div class="page-head" style="padding-top:1.2rem"><h1>' + esc(title) + "</h1></div>" + '<p class="text-muted text-center" style="max-width:840px;margin-inline:auto">قراءة ' + esc(title) + ' من القرآن الكريم بالخط العثماني برواية حفص عن عاصم، اضغط على الآية لعرض التفسير والتلاوة.</p>';
    var prevN = num > 1 ? num - 1 : null, nextN = kind === "page" ? (num < 604 ? num + 1 : null) : (num < (kind === "jaz" ? 30 : 60) ? num + 1 : null);
    var routeName = kind === "jaz" ? "jaz" : kind === "page" ? "page" : "hizb";
    $("#app").innerHTML = head + '<div id="optionsWrap"></div><div id="readingBody">' + spinner() + "</div>" +
      prevNextHTML(prevN ? { href: "#/" + routeName + "-" + prevN, label: (kind === "jaz" ? "الجزء " : kind === "page" ? "الصفحة " : "الحزب ") + (kind === "jaz" ? D.JUZ_NAMES[prevN - 1] : toAr(prevN)) } : null,
        nextN ? { href: "#/" + routeName + "-" + nextN, label: (kind === "jaz" ? "الجزء " : kind === "page" ? "الصفحة " : "الحزب ") + (kind === "jaz" ? D.JUZ_NAMES[nextN - 1] : toAr(nextN)) } : null);
    function done(ayahs) {
      if (my !== routeToken) return;
      RD = { kind: kind, surahNum: 0, all: ayahs, from: 1, to: 99999, mode: store.get("readMode", "mushaf") };
      RD.all.forEach(function (a) { AYAH_CACHE[a.g] = a; });
      $("#optionsWrap").innerHTML = optionsHTML(); syncModeSeg();
      var os = $("#optSpeed"); if (os) os.value = $("#playerSpeed").value;
      applyReading();
    }
    function fail() { if (my === routeToken) $("#readingBody").innerHTML = '<div class="empty-box">تعذر تحميل الآيات. تحقق من اتصالك ثم حدّث الصفحة.</div>'; }
    if (makePath) {
      api(makePath).then(function (d) { done(d.ayahs.map(function (a) { return normAyah(a); })); }).catch(fail);
    } else {
      var juz = Math.ceil(num / 2);
      api("/juz/" + juz + "/quran-uthmani").then(function (d) {
        var lo = (num - 1) * 4 + 1, hi = num * 4;
        done(d.ayahs.filter(function (a) { return a.hizbQuarter >= lo && a.hizbQuarter <= hi; }).map(function (a) { return normAyah(a); }));
      }).catch(fail);
    }
  }

  function viewJuzz() {
    document.title = "الأجزاء | وِرْد";
    document.getElementById("app").innerHTML = pageHead("fa-layer-group", "أجزاء القرآن الكريم", "تصفح واقرأ القرآن الكريم مقسماً إلى 30 جزءاً — اختر الجزء للبدء") +
      '<div class="surah-grid">' + D.JUZ_NAMES.map(function (jn, i) {
        var st = D.JUZ_STARTS[i];
        return '<a class="surah-card" href="#/jaz-' + (i + 1) + '"><span class="num-badge"><span>' + toAr(i + 1) + '</span></span><span style="flex:1"><span class="s-name">الجزء ' + jn + '</span><div class="s-meta">يبدأ من سورة ' + esc(surahName(st[0])) + " – الآية " + toAr(st[1]) + "</div></span>" + '<i class="fa-solid fa-chevron-left text-muted text-sm"></i></a>';
      }).join("") + "</div>";
  }
  function viewPages() {
    document.title = "صفحات المصحف | وِرْد";
    var btns = "";
    for (var i = 1; i <= 604; i++) btns += '<a class="btn btn--secondary btn--sm" href="#/page-' + i + '">' + toAr(i) + "</a>";
    $("#app").innerHTML = pageHead("fa-file-lines", "صفحات المصحف الشريف", "604 صفحة بالخط العثماني — اختر رقم الصفحة لقراءتها") +
      '<form class="filter-bar" id="gotoPageForm"><input class="input" id="gotoPageNum" type="number" min="1" max="604" placeholder="اذهب إلى صفحة رقم…" aria-label="رقم الصفحة"><button class="btn btn--primary" type="submit">اذهب</button></form>' +
      '<div class="flex flex-wrap gap-2 justify-center">' + btns + "</div>";
  }
  function viewHizb() {
    document.title = "أحزاب القرآن | وِرْد";
    var cards = "";
    for (var i = 1; i <= 60; i++) {
      cards += '<a class="surah-card" href="#/hizb-' + i + '"><span class="num-badge"><span>' + toAr(i) + '</span></span><span style="flex:1"><span class="s-name">الحزب ' + toAr(i) + '</span><div class="s-meta">من الجزء ' + D.JUZ_NAMES[Math.ceil(i / 2) - 1] + "</div></span>" + '<i class="fa-solid fa-chevron-left text-muted text-sm"></i></a>';
    }
    $("#app").innerHTML = pageHead("fa-bookmark", "أحزاب القرآن الكريم", "60 حزباً — كل حزب مقسم إلى أربعة أرباع، اختر الحزب للبدء بالقراءة") + '<div class="surah-grid">' + cards + "</div>";
  }

  function viewReaders() {
    document.title = "الاستماع إلى القرآن الكريم";
    var chips = D.READERS.map(function (r, i) { return '<button type="button" class="chip" data-act="chip-scroll" data-target="reader-card-' + i + '">' + esc(r.name) + "</button>"; }).join(" ");
    var cards = D.READERS.map(function (r, i) {
      return '<article class="reader-card" id="reader-card-' + i + '" data-readername="' + esc(normalize(r.name)) + '">' +
        '<span class="reader-avatar">' + esc(r.name.trim()[0]) + "</span>" +
        '<div style="flex:1;min-width:200px"><div class="rc-name">' + esc(r.name) + '</div><div class="rc-sub">' + esc(r.riwaya) + " • " + (r.type === "ayah" ? "تلاوة آية بآية" : "ملف سورة كاملة") + "</div></div>" +
        '<span class="flex gap-2 flex-wrap"><a class="btn btn--secondary btn--sm" href="#/reader/' + i + '">تحديد السورة فقط</a>' +
        '<button type="button" class="btn btn--primary btn--sm" data-act="play-full" data-r="' + i + '"><i class="fa-solid fa-play"></i> القرآن الكريم كاملاً</button></span></article>';
    }).join("");
    $("#app").innerHTML = pageHead("fa-headphones", "الاستماع إلى القرآن الكريم", "الاستماع إلى القرآن الكريم بتلاوة وصوت نخبة من قراء القرآن الكريم، بروايات مختلفة") +
      '<div class="card mb-4"><div class="fw-bold mb-2"><i class="fa-solid fa-bolt" style="color:var(--gold)"></i> الوصول السريع للقراء</div><div class="flex flex-wrap gap-2">' + chips + '</div></div>' +
      '<div class="filter-bar"><input class="input" type="search" data-filter="readers" placeholder="ابحث عن قارئ…"></div>' +
      '<div id="readersList">' + cards + '</div><div class="empty-box hidden mt-4" id="readersEmpty">لا توجد نتائج مطابقة.</div>';
  }

  function viewReader(idx) {
    if (!(idx >= 0 && idx < D.READERS.length)) { location.hash = "#/list"; return; }
    var r = D.READERS[idx];
    document.title = r.name + " | وِرْد";
    var rows = "";
    for (var n = 1; n <= 114; n++) {
      rows += '<div class="reader-row" data-surahrow="' + n + '" data-surahname="' + esc(normalize(surahName(n))) + '"><span class="num-badge" style="width:36px;height:36px;min-width:36px"><span>' + toAr(n) + '</span></span><span style="flex:1"><b>سورة ' + esc(surahName(n)) + '</b> <span class="text-muted text-sm">• ' + ayahWord(D.SURAH_AYAHS[n - 1]) + "</span></span>" +
        '<a class="icon-btn" href="#/read-' + n + '" title="قراءة السورة"><i class="fa-solid fa-book-open"></i></a>' +
        '<button type="button" class="btn btn--primary btn--sm" data-act="play-surah" data-r="' + idx + '" data-s="' + n + '"><i class="fa-solid fa-play"></i> استماع</button></div>';
    }
    $("#app").innerHTML =
      '<div class="page-head"><h1><i class="fa-solid fa-microphone-lines"></i> ' + esc(r.name) + '</h1><p>' + esc(r.riwaya) + " • رواية حفص عن عاصم — اختر السورة للاستماع، أو شغّل المصحف كاملاً بالتتابع</p></div>" +
      '<div class="flex gap-2 justify-center flex-wrap mb-4"><button type="button" class="btn btn--primary" data-act="play-full" data-r="' + idx + '"><i class="fa-solid fa-play"></i> تشغيل القرآن الكريم كاملاً</button><a class="btn btn--secondary" href="#/list"><i class="fa-solid fa-arrow-right"></i> كل القراء</a></div>' +
      '<div class="filter-bar"><input class="input" type="search" data-filter="reader-surahs" placeholder="ابحث عن سورة للاستماع…"></div>' +
      '<div id="readerSurahs">' + rows + '</div>';
  }

  var FULL_QURAN = null, FULL_INDEX = null;
  function loadFullQuran() {
    if (FULL_QURAN) return Promise.resolve(FULL_QURAN);
    return api("/quran/quran-uthmani").then(function (d) { FULL_QURAN = d.surahs; return FULL_QURAN; });
  }
  function loadSearchIndex() {
    if (FULL_INDEX) return Promise.resolve(FULL_INDEX);
    return loadFullQuran().then(function (surahs) {
      FULL_INDEX = [];
      surahs.forEach(function (s) {
        s.ayahs.forEach(function (a) {
          var text = a.text.replace(/^\uFEFF/, "");
          FULL_INDEX.push({ surahNum: s.number, g: a.number, n: a.numberInSurah, text: text, norm: normalizeWithMap(text).str });
        });
      });
      return FULL_INDEX;
    });
  }
  function viewSearch(q) {
    document.title = "البحث في القرآن الكريم";
    var my = ++routeToken;
    $("#app").innerHTML = pageHead("fa-magnifying-glass", "البحث في القرآن الكريم", "ابحث عن كلمة أو عبارة في آيات القرآن الكريم بالرسم العثماني — جرّب: الصبر، الجنة، الحمد لله") +
      '<form class="filter-bar" id="searchForm" style="max-width:760px;margin-inline:auto"><input class="input" id="searchInput" type="search" placeholder="اكتب كلمة أو عبارة للبحث في الآيات…" value="' + esc(q || "") + '" aria-label="نص البحث"><button class="btn btn--primary" type="submit"><i class="fa-solid fa-magnifying-glass"></i> بحث</button></form>' +
      '<div id="searchResults">' + (q ? spinner() + '<p class="text-center text-muted">جاري البحث عن «' + esc(q) + "»…</p>" : '<div class="empty-box">اكتب كلمة في الأعلى ثم اضغط بحث، وستظهر الآيات المطابقة مع تظليل موضع البحث.</div>') + "</div>";
    if (!q) return;
    var nq = normalize(q);
    if (!nq.trim()) { $("#searchResults").innerHTML = '<div class="empty-box">اكتب كلمة صحيحة للبحث.</div>'; return; }
    loadSearchIndex().then(function (index) {
      if (my !== routeToken) return;
      var results = [], nameMatches = [], seenSurah = {};
      index.forEach(function (a) {
        if (!seenSurah[a.surahNum] && normalize(surahName(a.surahNum)).indexOf(nq) >= 0) { seenSurah[a.surahNum] = 1; nameMatches.push(a.surahNum); }
        var idx = a.norm.indexOf(nq);
        if (idx >= 0) results.push({ surahNum: a.surahNum, g: a.g, n: a.n, text: a.text, idx: idx });
      });
      var html = "";
      if (nameMatches.length) html += '<h3 class="section-title" style="font-size:1.1rem"><i class="fa-solid fa-book-quran"></i> سور مطابقة</h3><div class="surah-grid mb-6">' + nameMatches.map(function (n) { return surahCard(n); }).join("") + "</div>";
      html += '<p class="text-muted mb-3">وجدنا <b>' + results.length + "</b> آية تحتوي على «" + esc(q) + "»</p>";
      if (!results.length && !nameMatches.length) html = '<div class="empty-box">لا توجد نتائج مطابقة لبحثك. جرّب كلمة أخرى بدون التشكيل.</div>';
      html += results.slice(0, 100).map(function (r) {
        var nm = normalizeWithMap(r.text);
        var start = nm.map[r.idx], end = nm.map[r.idx + nq.length - 1] + 1;
        var highlighted = esc(r.text.slice(0, start)) + "<mark>" + esc(r.text.slice(start, end)) + "</mark>" + esc(r.text.slice(end));
        return '<article class="result-card" data-act="search-open" data-g="' + r.g + '" data-s="' + r.surahNum + '"><div class="r-text">' + highlighted + '</div><div class="a-ref mt-2 flex gap-2 items-center flex-wrap"><span class="chip">سورة ' + esc(surahName(r.surahNum)) + " – الآية " + toAr(r.n) + '</span><span class="chip">اضغط لعرض التفسير والتلاوة</span></div></article>';
      }).join("");
      if (results.length > 100) html += '<p class="text-center text-muted">يتم عرض أول 100 نتيجة من ' + results.length + ".</p>";
      $("#searchResults").innerHTML = html;
    }).catch(function () { if (my === routeToken) $("#searchResults").innerHTML = '<div class="empty-box">تعذر تحميل بيانات البحث. تحقق من اتصالك وحاول مجدداً.</div>'; });
  }

  function viewCollection(key) {
    var col = D.COLLECTIONS[key];
    if (!col) { location.hash = "#/"; return; }
    var my = ++routeToken;
    document.title = col.title + " | وِرْد";
    $("#app").innerHTML = pageHead("fa-bookmark", esc(col.title), esc(col.desc)) +
      '<div class="flex gap-2 justify-center flex-wrap mb-4"><button type="button" class="btn btn--primary" data-act="play-collection"><i class="fa-solid fa-play"></i> تشغيل المجموعة كاملة</button><a class="btn btn--secondary" href="#/topics">كل المواضيع</a></div>' +
      '<div id="collBody">' + spinner() + "</div>";
    var reader = D.READERS[Player.readerIdx];
    Promise.all(col.refs.map(function (r) { return ayahObj(D.globalNum(r[0], r[1])); })).then(function (ayahs) {
      if (my !== routeToken) return;
      RD = { kind: "collection", surahNum: 0, all: ayahs, from: 1, to: 99999, mode: "list", seq: ayahs.map(function (a) { return a.g; }) };
      $("#collBody").innerHTML = listHTML(ayahs);
    }).catch(function () { if (my === routeToken) $("#collBody").innerHTML = '<div class="empty-box">تعذر تحميل الآيات.</div>'; });
  }
  function viewTopics() {
    document.title = "مواضيع القرآن";
    var keys = Object.keys(D.COLLECTIONS);
    $("#app").innerHTML = pageHead("fa-lightbulb", "مواضيع القرآن الكريم", "آيات مختارة مرتبة حسب الموضوع: الكرسي، السكينة، الأدعية، الصبر، الشكر وغيرها") +
      '<div class="tool-grid">' + keys.map(function (k) {
        var c = D.COLLECTIONS[k];
        return toolCard("fa-bookmark", esc(c.title), c.refs.length + (c.refs.length === 1 ? " آية" : " آيات") + " • " + esc(c.desc), "#/" + k);
      }).join("") + "</div>";
  }

  function viewNames() {
    document.title = "أسماء الله الحسنى";
    $("#app").innerHTML = pageHead("fa-star", "أسماء الله الحسنى", "أسماء الله التسعة والتسعون — قال رسول الله ﷺ: «إن لله تسعة وتسعمائة اسماً، من أحصاها دخل الجنة».") +
      '<div class="names-grid">' + D.ALLAH_NAMES.map(function (n, i) {
        return '<div class="name-card"><div class="n-num">' + toAr(i + 1) + '</div><div class="n-name">' + esc(n) + "</div></div>";
      }).join("") + "</div>";
  }

  /* ===== اختبار القرآن ===== */
  var QUIZ = null;
  function quizQuestions() {
    var statics = [
      { q: "ما أول سورة نزلت من القرآن الكريم؟", o: ["الفاتحة", "العلق", "المدثر", "الكهف"], a: 1 },
      { q: "ما أطول سورة في القرآن الكريم؟", o: ["آل عمران", "الشعراء", "البقرة", "الأعراف"], a: 2 },
      { q: "ما أقصر سورة في القرآن الكريم؟", o: ["العصر", "الناس", "الكوثر", "الإخلاص"], a: 2 },
      { q: "ما السورة التي تُسمى قلب القرآن؟", o: ["الكهف", "الملك", "الرحمن", "يس"], a: 3 },
      { q: "كم عدد سور القرآن الكريم؟", o: ["110 سور", "114 سورة", "116 سورة", "120 سورة"], a: 1 },
      { q: "كم عدد أجزاء القرآن الكريم؟", o: ["20 جزء", "25 جزء", "30 جزء", "40 جزء"], a: 2 },
      { q: "ما أعظم آية في القرآن الكريم؟", o: ["أول آية من الفاتحة", "آية الكرسي", "خواتيم البقرة", "أول آية من يس"], a: 1 },
      { q: "ما أطول آية في القرآن الكريم؟", o: ["آية الدين (البقرة 282)", "آية الكرسي", "آخر آية من آل عمران", "آية من سورة هود"], a: 0 },
      { q: "كم عدد السجدات في القرآن الكريم (التلاوة)؟", o: ["10 سجدات", "14 سجدة", "24 سجدة", "7 سجدات"], a: 1 },
      { q: "ما السورة التي لا تبدأ بالبسملة؟", o: ["الأنفال", "التوبة", "يونس", "يوسف"], a: 1 }
    ];
    var dyn = [];
    for (var k = 0; k < 4; k++) {
      var sn = 1 + Math.floor(Math.random() * 114);
      var cnt = D.SURAH_AYAHS[sn - 1];
      var optsSet = {}; optsSet[cnt] = 1;
      while (Object.keys(optsSet).length < 4) {
        var dlt = [1, -1, 2, -2, 5, -5, 10, -10, Math.floor(Math.random() * 21) - 10][Math.floor(Math.random() * 9)];
        var v = cnt + dlt; if (v >= 2 && v <= 300) optsSet[v] = 1;
      }
      var opts = Object.keys(optsSet).map(Number);
      for (var j = opts.length - 1; j > 0; j--) { var t = Math.floor(Math.random() * (j + 1)); var tmp = opts[j]; opts[j] = opts[t]; opts[t] = tmp; }
      dyn.push({ q: "كم عدد آيات سورة " + surahName(sn) + "؟", o: opts.map(String), a: opts.indexOf(cnt) });
    }
    var all = statics.concat(dyn);
    for (var j2 = all.length - 1; j2 > 0; j2--) { var t2 = Math.floor(Math.random() * (j2 + 1)); var tmp2 = all[j2]; all[j2] = all[t2]; all[t2] = tmp2; }
    return all.slice(0, 10);
  }
  function viewQuiz() {
    document.title = "اختبار القرآن الكريم";
    QUIZ = null;
    $("#app").innerHTML = pageHead("fa-circle-question", "اختبار القرآن الكريم", "10 أسئلة متنوعة حول سور القرآن وآياته — هل أنت مستعد؟") +
      '<div class="card" id="quizBox" style="max-width:720px;margin-inline:auto;text-align:center">' +
      '<div style="font-size:3rem;color:var(--accent)"><i class="fa-solid fa-circle-question"></i></div>' +
      '<p class="text-muted">أسئلة في أعداد السور والآيات وأسمائها وفضائلها. اضغط للبدء، وستظهر النتيجة في النهاية.</p>' +
      '<button type="button" class="btn btn--primary" data-act="quiz-start" style="padding:.7rem 2rem"><i class="fa-solid fa-play"></i> ابدأ الاختبار</button></div>';
  }
  function renderQuizQ() {
    var box = $("#quizBox"); if (!box || !QUIZ) return;
    var q = QUIZ.list[QUIZ.i];
    box.style.textAlign = "start";
    box.innerHTML = '<div class="flex justify-between items-center flex-wrap gap-2 mb-3"><span class="chip">السؤال ' + toAr(QUIZ.i + 1) + " من " + toAr(QUIZ.list.length) + '</span><span class="chip" style="color:var(--gold)">النقاط: ' + toAr(QUIZ.score) + '</span></div>' +
      '<div class="fw-bold mb-4" style="font-size:1.2rem">' + esc(q.q) + "</div>" +
      q.o.map(function (o, idx) { return '<button type="button" class="quiz-opt" data-act="quiz-opt" data-i="' + idx + '">' + esc(o) + "</button>"; }).join("") +
      '<div id="quizFeedback"></div>';
  }

  function viewKhatma() {
    document.title = "حاسبة ختم القرآن";
    $("#app").innerHTML = pageHead("fa-calculator", "حاسبة ختم القرآن الكريم", "احسب صفحات الورد اليومي المناسبة لهدفك، واعرف تاريخ ختمك المتوقع") +
      '<div class="card" style="max-width:760px;margin-inline:auto">' +
      '<div class="flex flex-wrap gap-3 mb-4"><button type="button" class="btn btn--secondary btn--sm" data-act="khatma-days" data-days="7">ختمة أسبوع</button><button type="button" class="btn btn--secondary btn--sm" data-act="khatma-days" data-days="15">15 يوم</button><button type="button" class="btn btn--secondary btn--sm" data-act="khatma-days" data-days="30">30 يوم (شهر)</button><button type="button" class="btn btn--secondary btn--sm" data-act="khatma-days" data-days="60">60 يوم</button><button type="button" class="btn btn--secondary btn--sm" data-act="khatma-days" data-days="90">90 يوم</button></div>' +
      '<div class="grid gap-4" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">' +
      '<div><label class="field-label" for="khDays">عدد أيام الختمة المستهدفة</label><input class="input" id="khDays" type="number" min="1" max="3650" value="30" style="width:100%"></div>' +
      '<div><label class="field-label" for="khDone">الصفحات المقروءة حتى الآن (من 604)</label><input class="input" id="khDone" type="number" min="0" max="604" value="0" style="width:100%"></div>' +
      '<div><label class="field-label" for="khPerDay">أو: صفحات أستطيع قراءتها يومياً</label><input class="input" id="khPerDay" type="number" min="1" max="604" placeholder="اتركه فارغاً للحساب التلقائي" style="width:100%"></div></div>' +
      '<div id="khOut" class="mt-4"></div></div>' +
      '<div class="card mt-4" style="max-width:760px;margin-inline:auto"><h3 class="fw-bold mb-2"><i class="fa-solid fa-hand-holding-heart" style="color:var(--gold)"></i> دعاء ختم القرآن</h3><p class="text-muted" style="line-height:2">اللهم اجعل القرآن العظيم ربيعَ قلوبنا، ونورَ صدورنا، وجلاءَ أحزاننا، وذهابَ همومنا، اللهم ذكّرنا منه ما نُسّينا، وعلّمنا منه ما جهلنا، وارزقنا تلاوته آناء الليل وأطراف النهار على الوجه الذي يرضيك عنا. وصلى الله وسلم على نبينا محمد وعلى آله وصحبه أجمعين.</p></div>';
    updateKhatma();
  }
  function updateKhatma() {
    var out = $("#khOut"); if (!out) return;
    var days = Math.max(1, parseInt(($("#khDays") || {}).value || "30", 10) || 30);
    var done = Math.min(604, Math.max(0, parseInt(($("#khDone") || {}).value || "0", 10) || 0));
    var perInput = parseFloat(($("#khPerDay") || {}).value || "");
    var remain = 604 - done;
    var perDay, needDays;
    if (!isNaN(perInput) && perInput > 0) { perDay = perInput; needDays = Math.ceil(remain / perDay); }
    else { perDay = remain / days; needDays = days; }
    var finish = new Date(); finish.setDate(finish.getDate() + needDays);
    var dateStr = finish.toLocaleDateString("ar-EG", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
    out.innerHTML = '<div class="alert-box"><div class="grid gap-3" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr))">' +
      metaItem("الصفحات المتبقية", toAr(remain) + " صفحة") +
      metaItem("صفحات في اليوم", toAr(Math.ceil(perDay * 10) / 10)) +
      metaItem("أجزاء في اليوم تقريباً", toAr(Math.round(perDay / 20.13 * 100) / 100)) +
      metaItem("أيام متبقية للختم", toAr(needDays) + " يوم") +
      '</div><p class="mt-3 mb-2">بتوفيق الله، ستنهي ختمة القرآن الكريم بحلول</p><p class="fw-bold" style="font-size:1.15rem;color:var(--accent)">' + esc(dateStr) + "</p>" +
      '<p class="text-sm text-muted">نصيحة: ورد الصباح بعد الفجر وورد المساء قبل النوم يجعلان الالتزام أسهل — ثبّت وقتاً لا يتغير.</p></div>';
  }

  function viewHifz() {
    document.title = "اختبار الحفظ";
    var opts = "";
    for (var i = 1; i <= 114; i++) opts += '<option value="' + i + '"' + (i === 112 ? " selected" : "") + ">سورة " + esc(surahName(i)) + "</option>";
    $("#app").innerHTML = pageHead("fa-clipboard-check", "اختبار الحفظ والتسميع", "اختر سورة ثم اضغط «آية جديدة مخفية»: سمّع الآية من ذاكرتك ثم اكشفها للمقارنة") +
      '<div class="filter-bar" style="max-width:760px;margin-inline:auto"><select class="select" id="hifzSurah">' + opts + '</select><button type="button" class="btn btn--primary" data-act="hifz-new"><i class="fa-solid fa-eye-slash"></i> آية جديدة مخفية</button><button type="button" class="btn btn--secondary" data-act="hifz-showall">إظهار كل الآيات</button></div>' +
      '<div id="hifzBody"><div class="empty-box">اختر سورة واضغط «آية جديدة مخفية» لبدء اختبار الحفظ.</div></div>';
  }
  var HIFZ = { ayahs: [], hidden: null };
  function renderHifz() {
    var body = $("#hifzBody"); if (!body) return;
    body.innerHTML = '<div class="ayah-list-mode">' + HIFZ.ayahs.map(function (a) {
      var hidden = HIFZ.hidden === a.g;
      var shownText = hidden ? '<span class="text-muted">۞ ۞ ۞ آية مخفية — سمّعها ثم اكشفها ۞ ۞ ۞</span>' : esc(stripBasmala(a.text, a.surahNum, a.n));
      var revealBtn = hidden ? '<button type="button" class="btn btn--primary btn--sm" data-act="hifz-reveal" data-g="' + a.g + '"><i class="fa-solid fa-eye"></i> إظهار الآية</button>' : "";
      return '<article class="ayah-card" data-g="' + a.g + '"><div class="a-text">' + shownText + ' <span class="ayah-end">﴿' + toAr(a.n) + "﴾</span></div>" +
        '<div class="a-ref"><span class="chip">الآية ' + toAr(a.n) + "</span>" + revealBtn + "</div></article>";
    }).join("") + "</div>";
  }

  var RADIOS = null;
  function viewLive() {
    document.title = "إذاعة القرآن الكريم";
    var my = ++routeToken;
    $("#app").innerHTML = pageHead("fa-radio", "إذاعة القرآن الكريم", "قنوات بث مباشر لتلاوات قرآنية على مدار الساعة — اختر محطة واضغط تشغيل") +
      '<div class="filter-bar" style="max-width:760px;margin-inline:auto"><input class="input" type="search" data-filter="radios" placeholder="ابحث عن محطة أو قارئ…"></div>' +
      '<div id="liveBody">' + spinner() + "</div>";
    fetch("https://mp3quran.net/api/v3/radios?language=ar").then(function (r) { return r.json(); }).then(function (d) {
      if (my !== routeToken) return;
      RADIOS = (d.radios || []).filter(function (x) { return x.url; });
      renderRadios("");
    }).catch(function () { if (my === routeToken) $("#liveBody").innerHTML = '<div class="empty-box">تعذر تحميل قائمة المحطات. حاول مجدداً بعد قليل.</div>'; });
  }
  function renderRadios(q) {
    var body = $("#liveBody"); if (!body || !RADIOS) return;
    var nq = normalize(q || "");
    var list = RADIOS.filter(function (r, i) { r._i = i; return !nq || normalize(r.name).indexOf(nq) >= 0; });
    body.innerHTML = '<p class="text-muted mb-3">عدد المحطات المتاحة: <b>' + list.length + "</b></p>" +
      list.slice(0, 120).map(function (r) {
        return '<div class="reader-row" data-radioname="' + esc(normalize(r.name)) + '"><span class="reader-avatar" style="width:44px;height:44px;min-width:44px"><i class="fa-solid fa-radio"></i></span><span class="r-name">' + esc(r.name) + '</span><button type="button" class="btn btn--primary btn--sm" data-act="radio-play" data-i="' + r._i + '"><i class="fa-solid fa-play"></i> تشغيل</button></div>';
      }).join("") + (list.length > 120 ? '<p class="text-center text-muted mt-3">يتم عرض أول 120 محطة — استخدم البحث للوصول إلى محطة محددة.</p>' : "");
  }

  function viewVideos() {
    document.title = "فيديوهات القرآن الكريم";
    $("#app").innerHTML = pageHead("fa-video", "فيديوهات القرآن الكريم", "مقاطع مرئية لتلاوات قرآنية مؤثرة — اضغط أي مقطع للمشاهدة") +
      '<div class="mt-4">' + videoCards(D.VIDEOS) + "</div>";
  }
  function viewKids() {
    document.title = "تعليم القرآن للأطفال";
    var cards = "";
    for (var i = 78; i <= 114; i++) cards += surahCard(i);
    var tips = [
      "ابدأوا بالسور القصيرة من جزء عمّ وحفظها آية آية مع التكرار والتلقين.",
      "شجّعوا الطفل على الاستماع لتلاوة واضحة قبل الحفظ، فالسمع نصف الحفظ.",
      "كافئوا الطفل عند إتمام كل سورة، واجعلوا الحفظ لعبة ممتعة لا واجباً ثقيلاً.",
      "راجعوا ما سبق كل أسبوع حتى لا ينسى الطفل ما حفظه.",
      "علّموه آداب المصحف: الوضوء، ومسك المصحف باليد اليمنى، وعدم مقاطعة القارئ."
    ];
    $("#app").innerHTML = pageHead("fa-child-reaching", "تعليم القرآن للأطفال", "سور قصيرة مناسبة للحفظ والتلاوة للأطفال والناشئة من جزء عمّ") +
      '<div class="card mb-6"><h3 class="fw-bold mb-3"><i class="fa-solid fa-lightbulb" style="color:var(--gold)"></i> نصائح ذهبية لتعليم الطفل القرآن</h3><ul class="text-muted" style="line-height:2.1;margin:0;padding-inline-start:1.2rem">' + tips.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul></div>" +
      '<h2 class="section-title"><i class="fa-solid fa-book-quran"></i> سور جزء عمّ (78 – 114)</h2><div class="surah-grid">' + cards + "</div>";
    loadMeta().then(refreshMetaSpans);
  }
  function viewCar() {
    document.title = "وضع القيادة";
    var opts = D.READERS.map(function (r, i) { return '<option value="' + i + '"' + (i === Player.readerIdx ? " selected" : "") + ">" + esc(r.name) + "</option>"; }).join("");
    var cur = Player.surahNum || 1;
    $("#app").innerHTML =
      '<div class="page-head"><h1><i class="fa-solid fa-car"></i> وضع القيادة</h1><p>واجهة كبيرة لمسية أثناء القيادة: اسم السورة واضح وأزرار ضخمة للتنقل والتحكم بالتلاوة.</p></div>' +
      '<div class="card big-card" style="max-width:760px;margin-inline:auto">' +
      '<div class="text-muted">التلاوة الحالية</div><div id="carSurahName" style="font-size:2.4rem;font-weight:800;margin:.4rem 0 1rem">سورة ' + esc(surahName(cur)) + "</div>" +
      '<div class="mb-4"><label class="field-label" for="carReader">القارئ</label><select class="select" id="carReader" style="width:100%;max-width:420px;padding:.8rem">' + opts + "</select></div>" +
      '<div class="grid gap-3" style="grid-template-columns:repeat(3,1fr);max-width:640px;margin-inline:auto">' +
      '<button type="button" class="btn btn--secondary car-btn" data-act="car-prev"><i class="fa-solid fa-backward-step"></i> السابق</button>' +
      '<button type="button" class="btn btn--primary car-btn" data-act="car-play"><i class="fa-solid fa-play"></i> تشغيل</button>' +
      '<button type="button" class="btn btn--secondary car-btn" data-act="car-next">التالي <i class="fa-solid fa-forward-step"></i></button></div>' +
      '<p class="text-sm text-muted mt-4">اضغط «التالي» أو «السابق» للتنقل بين السور دون النظر إلى الشاشة طويلاً، واستمع بأمان.</p></div>';
  }
  var CAR = { surah: 1 };
  function viewHelp() {
    document.title = "مساعدة | وِرْد";
    var faqs = [
      ["كيف أحفظ موضع القراءة؟", "اضغط على أي آية لفتح تفاصيلها، ثم اضغط «حفظ الموضع» في الأعلى. ستجد موضعك محفوظاً في «حسابي» وعلى الصفحة الرئيسية بعنوان «متابعة القراءة». تُحفظ العلامات على جهازك محلياً."],
      ["كيف أستمع إلى التلاوة آية آية؟", "في صفحة السورة اختر القارئ من «خيارات القراءة والتحكم» ثم اضغط تشغيل. بعض القراء يُقرأون بالتلاوة المتسلسلة آيةً آية مع تمييز الآية الحالية، ويمكنك تكرار كل آية من خيار «تكرار الآية» وتغيير السرعة."],
      ["كيف أبحث عن كلمة في القرآن؟", "افتح صفحة «البحث في القرآن» واكتب الكلمة بدون تشكيل (مثال: الصبر، الجنة، الحمد لله). ستظهر كل الآيات المطابقة مع تظليل موضع الكلمة، وبضغط أي نتيجة تنتقل إلى الآية مع تفسيرها."],
      ["ما طريقة تغيير حجم الخط والوضع الليلي؟", "في صفحة القراءة توجد أدوات «أ+» و«أ−» لتكبير خط المصحف، ويُحفظ اختيارك. ولتبديل الوضع الليلي/النهاري استخدم أيقونة القمر في الأعلى — يتبع الموقع نفس ألوانه الداكنة والفاتحة."],
      ["هل أحتاج حساباً لاستخدام الموقع؟", "لا. القراءة والاستماع والتفسير وحفظ الموضع والمفضلة تعمل مباشرة على جهازك دون حساب ودون إعلانات. صفحة «حسابي» تجمع علاماتك ومواضعك المحفوظة محلياً."],
      ["ما الفرق بين «متصل» و«آيات منفصلة»؟", "وضع «متصل» يعرض المصحف بنص متصل كما في الطبعة الورقية، بينما «آيات منفصلة» يعرض كل آية في بطاقة مستقلة مع مرجعها (الجزء والصفحة) — مفيد للدراسة والحفظ."],
      ["ما معنى وضع الحفظ؟", "فعّل خيار «إيقاف التلاوة عند فتح الآية» في خيارات القراءة، وعند فتح أي آية أثناء التلاوة ستتوقف مؤقتاً حتى لا تفوتك متابعة القراءة — وهو مفيد لمن يتلو مع القارئ."],
      ["كيف أثبّت التطبيق على جوالي؟", "افتح صفحة «التطبيق» ثم اضغط «تثبيت التطبيق»، أو من قائمة المتصفح اختر «إضافة إلى الشاشة الرئيسية». سيعمل التطبيق بنفس الواجهة وبأيقونة مستقلة."]
    ];
    $("#app").innerHTML = pageHead("fa-regular fa-circle-question", "المساعدة والأسئلة الشائعة", "إجابات سريعة عن القراءة والاستماع والحفظ والبحث في الموقع") +
      '<div style="max-width:820px;margin-inline:auto">' + faqs.map(function (f) {
        return '<details class="faq-item"><summary>' + esc(f[0]) + '</summary><div class="faq-body">' + esc(f[1]) + "</div></details>";
      }).join("") +
      '<div class="card mt-4 flex gap-3 flex-wrap items-center"><div style="flex:1;min-width:220px"><div class="fw-bold">لم تجد إجابتك؟</div><div class="text-sm text-muted">تصفح القراء أو ابدأ القراءة من الفهرس، أو راجع صفحات الأدوات.</div></div><a class="btn btn--primary" href="#/browse">ابدأ القراءة</a><a class="btn btn--secondary" href="#/apps">تنزيل التطبيق</a></div></div>';
  }
  function viewAuth() {
    document.title = "حسابي | وِرْد";
    var last = store.get("lastPos", null), bms = getBookmarks(), favs = getFavorites();
    function listHTML(list, key, emptyMsg) {
      if (!list.length) return '<div class="empty-box">' + emptyMsg + "</div>";
      return list.map(function (x) {
        return '<div class="reader-row"><span style="flex:1;min-width:200px"><b>سورة ' + esc(surahName(x.s)) + " – الآية " + toAr(x.n) + '</b><div class="text-muted text-sm" style="font-family:\'Amiri Quran\',serif;font-size:1.05rem;line-height:1.9">' + esc(x.text) + "…</div></span>" +
          '<button type="button" class="btn btn--primary btn--sm" data-act="continue-reading" data-g="' + x.g + '" data-s="' + x.s + '">فتح</button>' +
          '<button type="button" class="icon-btn" data-act="del-saved" data-key="' + key + '" data-g="' + x.g + '" title="حذف"><i class="fa-solid fa-trash"></i></button></div>';
      }).join("");
    }
    $("#app").innerHTML = pageHead("fa-user", "محفوظاتي", "حفظ موضع الوقوف والمفضلة والوصول إليها من أي صفحة. البيانات محفوظة على جهازك محلياً بأمان.") +
      '<div class="card mb-6" style="border-inline-start:5px solid var(--accent)"><div class="flex gap-3 items-center flex-wrap"><span class="tool-ico"><i class="fa-solid fa-bookmark"></i></span><div style="flex:1;min-width:220px"><div class="fw-bold">حفظ موضع الوقوف</div><div class="text-sm text-muted">' +
      (last && last.s ? "آخر موضع: سورة " + esc(surahName(last.s)) + " – الآية " + toAr(last.n) : "لم تحفظ موضع وقوف بعد. افتح أي آية واضغط «حفظ الموضع» وستجده هنا.") + "</div></div>" +
      (last && last.s ? '<button type="button" class="btn btn--primary" data-act="continue-reading" data-g="' + last.g + '" data-s="' + last.s + '">متابعة القراءة</button>' : '<a class="btn btn--primary" href="#/browse">ابدأ القراءة</a>') +
      "</div></div>" +
      '<h2 class="section-title"><i class="fa-solid fa-bookmark"></i> علاماتي (' + toAr(bms.length) + ')</h2><div class="mb-6">' + listHTML(bms, "bookmarks", "لا توجد علامات بعد — اضغط «حفظ الموضع» داخل أي آية.") + "</div>" +
      '<h2 class="section-title"><i class="fa-solid fa-star" style="color:var(--gold)"></i> مفضلتي (' + toAr(favs.length) + ')</h2><div class="mb-6">' + listHTML(favs, "favorites", "لا توجد آيات مفضلة بعد — اضغط نجمة «المفضلة» داخل أي آية.") + "</div>" +
      '<div class="flex gap-2 flex-wrap"><button type="button" class="btn btn--danger" data-act="clear-bookmarks">مسح علاماتي</button><button type="button" class="btn btn--danger" data-act="clear-favorites">مسح مفضلتي</button><button type="button" class="btn btn--danger" data-act="reset-all">إعادة تعيين كل البيانات</button></div>';
  }
  function viewApps() {
    document.title = "ثبّت تطبيق وِرْد";
    $("#app").innerHTML = pageHead("fa-mobile-screen", "ثبّت «وِرْد» على جهازك", "ثبّت هذا التطبيق على جوالك أو حاسوبك واستمتع بنفس تجربة الموقع: قراءة واستماع وتفسير بدون إعلانات") +
      '<div class="card" style="max-width:760px;margin-inline:auto;text-align:center"><div style="font-size:3.2rem;color:var(--accent)"><i class="fa-solid fa-book-quran"></i></div>' +
      '<h3 class="fw-bold">وِرْد — تطبيق ويب تقدمي PWA</h3><p class="text-muted">يعمل على أندرويد وآيفون والحاسوب عبر المتصفح، بحجم خفيف وبدون متجر تطبيقات.</p>' +
      '<div class="flex gap-2 justify-center flex-wrap mt-4"><button type="button" class="btn btn--primary" data-act="install-app" id="installBtn" style="padding:.7rem 1.8rem"><i class="fa-solid fa-download"></i> تثبيت التطبيق</button><a class="btn btn--secondary" href="#/browse">ابدأ القراءة الآن</a></div>' +
      '<p class="text-sm text-muted mt-3">إن لم يظهر زر التثبيت، افتح قائمة المتصفح واختر «إضافة إلى الشاشة الرئيسية» أو «تثبيت التطبيق».</p></div>' +
      '<div class="tool-grid mt-6" style="max-width:960px;margin-inline:auto">' +
      toolCard("fa-book-open", "قراءة بالخط العثماني", "نص متصل أو آيات منفصلة") + toolCard("fa-headphones", "استماع آية بآية", "عشرات القراء مع التكرار") + toolCard("fa-book", "التفسير الميسر والجلالين", "داخل كل آية") + toolCard("fa-magnifying-glass", "بحث فوري", "مع تظليل النتائج") + toolCard("fa-moon", "وضع ليلي ونهاري", "مطابق لألوان الموقع") + toolCard("fa-bookmark", "حفظ الموضع والمفضلة", "على جهازك محلياً") +
      "</div>";
  }

  /* ===== نافذة الترحيب (مثل الموقع الأصلي) ===== */
  function showWelcome() {
    openGeneric("مرحباً بك في وِرْد",
      '<div class="text-center mb-4"><div style="font-size:2.6rem;color:var(--accent)"><i class="fa-solid fa-book-open"></i></div><p class="text-muted mt-2" style="max-width:460px;margin-inline:auto;line-height:2">رفيقُك الهادئ لقراءة القرآن الكريم واستماعه وتدبّره. ابدأ وِرْدَك اليوم، وسيتذكّر موضعَ وقوفك أينما عدتَ إليه.</p></div>' +
      '<div class="flex gap-3 items-center mb-3"><span class="tool-ico"><i class="fa-solid fa-bookmark"></i></span><div><div class="fw-bold">حفظ موضع الوقوف</div><div class="text-sm text-muted">تُحفظ علاماتك ومفضلتك على جهازك، وتجدها دائماً في «محفوظاتي».</div></div></div>' +
      '<div class="flex gap-3 items-center mb-3"><span class="tool-ico"><i class="fa-solid fa-headphones"></i></span><div><div class="fw-bold">تلاوة بصوت من تحب</div><div class="text-sm text-muted">عشرات القرّاء بتلاوةٍ آيةً آية مع التفسير والتكرار وتغيير السرعة.</div></div></div>' +
      '<div class="grid gap-2 mb-4" style="grid-template-columns:1fr 1fr"><a class="btn btn--primary justify-center" href="#/browse" data-close-generic-link><i class="fa-solid fa-book-quran"></i> ابدأ القراءة</a><a class="btn btn--secondary justify-center" href="#/list" data-close-generic-link><i class="fa-solid fa-headphones"></i> اختر صوتاً للتلاوة</a></div>' +
      '<div class="flex items-center justify-between gap-3"><label class="flex items-center gap-2 text-sm" style="cursor:pointer"><input id="welcomeDisable" type="checkbox" style="accent-color:var(--accent);width:17px;height:17px"><span style="color:var(--accent);font-weight:700">عدم عرض هذه الرسالة مرة أخرى</span></label><button type="button" class="btn btn--secondary btn--sm" data-act="welcome-save">حفظ</button></div>');
  }
  function showBell() {
    openGeneric("التنبيهات",
      '<div class="empty-box"><i class="fa-regular fa-bell" style="font-size:1.8rem;color:var(--accent)"></i><p class="mt-3 mb-2">لا توجد تحديثات جديدة حالياً.</p><p class="text-sm">ثبّت التطبيق من صفحة «التطبيق» لتصلك إشعارات بالتحديثات الجديدة.</p><div class="mt-3"><a class="btn btn--primary btn--sm" href="#/apps" data-close-generic-link>صفحة التطبيق</a></div></div>');
  }

  /* ===== التعامل مع الأحداث ===== */
  function goContinue(g, s) {
    try { sessionStorage.setItem("wird_pending_ayah", String(g)); } catch (e) {}
    location.hash = "#/read-" + s;
    if (RD && RD.surahNum === s) { ayahObj(g).then(function (a) { openAyahPopup(a); }); }
  }
  document.addEventListener("click", function (e) {
    var closeGen = e.target.closest("[data-close-generic], [data-close-generic-link]");
    if (closeGen) { closeGeneric(); }
    if (e.target.closest("[data-close-overlay]")) closeAyah();
    var t = e.target.closest("[data-act]");
    // فتح الآية بالنقر على بطاقة/نص الآية (بدون زر تشغيل)
    var ayahEl = e.target.closest(".ayah, .ayah-card");
    if (ayahEl && !e.target.closest("[data-act]")) {
      var g = +ayahEl.dataset.g;
      ayahObj(g).then(function (a) { openAyahPopup(a || { g: g, surahNum: +ayahEl.dataset.s, n: +ayahEl.dataset.n, text: "" }); });
      return;
    }
    if (!t) return;
    var act = t.dataset.act;
    if (act === "play-surah") { playSurah(+t.dataset.r, +t.dataset.s, {}); }
    else if (act === "play-full") { playSurah(+t.dataset.r, 1, { playlist: true }); toast("بدأ تشغيل القرآن الكريم كاملاً بصوت " + D.READERS[+t.dataset.r].name); }
    else if (act === "play-collection") { if (RD && RD.seq) { var cri = D.READERS[Player.readerIdx].type === "ayah" ? Player.readerIdx : 0; playSequence(cri, RD.seq, "مجموعة آيات مختارة", D.READERS[cri].name); } }
    else if (act === "playOne") { e.preventDefault(); e.stopPropagation(); var gg = +t.dataset.g; var rr = D.READERS[Player.readerIdx].type === "ayah" ? Player.readerIdx : 0; playSingleAyah(rr, gg, "تلاوة الآية"); }
    else if (act === "opt-play") {
      var optR = $("#optReader"); var ridx = optR ? +optR.value : Player.readerIdx;
      if (Player.mode && RD && Player.surahNum === RD.surahNum && RD.surahNum) { togglePlayPause(); }
      else if (RD) {
        var sn2 = RD.surahNum || (RD.all[0] ? RD.all[0].surahNum : 1);
        if (D.READERS[ridx].type === "surah" && RD.surahNum) playSurah(ridx, sn2, {});
        else playSurah(ridx, sn2, { seq: RD.seq });
      }
    }
    else if (act === "chip-scroll") { var el = document.getElementById(t.dataset.target); if (el) el.scrollIntoView({ behavior: "smooth", block: "center" }); }
    else if (act === "video") { openGeneric(esc(t.dataset.title), '<div style="aspect-ratio:16/9"><iframe style="width:100%;height:100%;border:0;border-radius:10px" src="https://www.youtube.com/embed/' + t.dataset.id + '" title="' + esc(t.dataset.title) + '" allow="accelerometer; autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>', true); }
    else if (act === "continue-reading") { goContinue(+t.dataset.g, +t.dataset.s); }
    else if (act === "search-open") { goContinue(+t.dataset.g, +t.dataset.s); }
    else if (act === "toggle-options") { var b = $("#optionsBody"); if (b) { var hide = b.style.display === "none"; b.style.display = hide ? "" : "none"; t.innerHTML = '<i class="fa-solid fa-chevron-' + (hide ? "up" : "down") + '"></i>'; } }
    else if (act === "font-inc") setFontSize(0.15);
    else if (act === "font-dec") setFontSize(-0.15);
    else if (act === "mode-mushaf" || act === "mode-list") { if (RD) { RD.mode = act === "mode-list" ? "list" : "mushaf"; store.set("readMode", RD.mode); syncModeSeg(); applyReading(); } }
    else if (act === "toggle-theme2") toggleTheme();
    else if (act === "fullscreen") { if (document.fullscreenElement) document.exitFullscreen(); else { var w = $(".reading-wrap") || document.documentElement; (w.requestFullscreen || document.documentElement.requestFullscreen).call(w).catch(function () {}); } }
    else if (act === "surah-info") {
      if (!RD) return;
      var first = RD.all[0] || {}, m = META && RD.surahNum ? META[RD.surahNum] : null;
      openGeneric("معلومات السورة",
        '<div class="meta-grid">' +
        metaItem("اسم السورة", "سورة " + surahName(RD.surahNum)) +
        metaItem("الاسم بالإنجليزية", (RD.englishName || (m && m.englishName) || "—")) +
        metaItem("نوع السورة", RD.revelationType ? typeAr(RD.revelationType) : (m ? typeAr(m.revelationType) : "—")) +
        metaItem("عدد الآيات", toAr(D.SURAH_AYAHS[RD.surahNum - 1])) +
        metaItem("تبدأ في الجزء", first.juz ? D.JUZ_NAMES[first.juz - 1] : "—") +
        metaItem("الصفحة الأولى", first.page ? toAr(first.page) : "—") +
        metaItem("الحزب", first.hizbQuarter ? "الحزب " + toAr(Math.ceil(first.hizbQuarter / 4)) : "—") +
        "</div>" + '<p class="text-sm text-muted mt-3">رواية حفص بن عاصم بالخط العثماني — نسخة المدينة المنورة.</p>');
    }
    else if (act === "save-position") { var sel = RD && RD.all && RD.all[0]; if (POP) sel = POP; if (sel) { var on = toggleIn("bookmarks", sel); saveLast(sel); toast(on ? "تم حفظ موضع الوقوف بنجاح" : "أزيل موضع الوقوف من العلامات"); refreshBookmarkMarks(); } }
    else if (act === "pop-bookmark") { if (POP) { var on2 = toggleIn("bookmarks", POP); saveLast(POP); renderPopupActions(); refreshBookmarkMarks(); toast(on2 ? "تم حفظ موضع الوقوف" : "أزيل من العلامات"); } }
    else if (act === "pop-favorite") { if (POP) { var on3 = toggleIn("favorites", POP); renderPopupActions(); toast(on3 ? "أضيفت إلى المفضلة" : "أزيلت من المفضلة"); } }
    else if (act === "pop-copy") { if (POP) { copyText(ayahShareText(POP)); } }
    else if (act === "pop-share") { if (POP) shareText(ayahShareText(POP)); }
    else if (act === "pop-play") { if (POP) { var r0 = D.READERS[Player.readerIdx].type === "ayah" ? Player.readerIdx : 0; playSingleAyah(r0, POP.g, "سورة " + surahName(POP.surahNum) + " – الآية " + POP.n); } }
    else if (act === "pop-play-reader") { if (POP) playSingleAyah(+t.dataset.r, POP.g, "سورة " + surahName(POP.surahNum) + " – الآية " + POP.n); }
    else if (act === "tab") showPopTab(t.dataset.tab);
    else if (act === "quiz-start") { QUIZ = { list: quizQuestions(), i: 0, score: 0, answered: false }; renderQuizQ(); }
    else if (act === "quiz-opt") {
      if (!QUIZ || QUIZ.answered) return; QUIZ.answered = true;
      var qi = +t.dataset.i, q = QUIZ.list[QUIZ.i];
      var ok = qi === q.a; if (ok) QUIZ.score++;
      $$(".quiz-opt").forEach(function (b, idx) { b.disabled = true; if (idx === q.a) b.classList.add("correct"); else if (idx === qi) b.classList.add("wrong"); });
      var fb = $("#quizFeedback");
      fb.innerHTML = '<div class="alert-box mt-3 flex items-center justify-between flex-wrap gap-2"><span class="fw-bold" style="color:' + (ok ? "var(--success)" : "var(--error)") + '">' + (ok ? "إجابة صحيحة، أحسنت!" : "إجابة خاطئة — الإجابة الصحيحة: " + esc(q.o[q.a])) + '</span><button type="button" class="btn btn--primary btn--sm" data-act="quiz-next">' + (QUIZ.i + 1 >= QUIZ.list.length ? "عرض النتيجة" : "السؤال التالي") + "</button></div>";
    }
    else if (act === "quiz-next") {
      if (!QUIZ) return;
      QUIZ.i++; QUIZ.answered = false;
      if (QUIZ.i >= QUIZ.list.length) {
        var pct = Math.round(QUIZ.score / QUIZ.list.length * 100);
        var msg = pct >= 80 ? "ممتاز! معرفتك بالقرآن قوية، بارك الله فيك." : pct >= 50 ? "جيد! واصل القراءة والمراجعة لرفع مستواك." : "بداية جيدة — تصفح السور وآياتها ثم عد وحاول مجدداً.";
        $("#quizBox").innerHTML = '<div style="font-size:3rem;color:var(--gold)"><i class="fa-solid fa-trophy"></i></div><h3 class="fw-bold">نتيجتك: ' + toAr(QUIZ.score) + " من " + toAr(QUIZ.list.length) + " (" + toAr(pct) + '%)</h3><p class="text-muted">' + msg + '</p><div class="flex gap-2 justify-center flex-wrap mt-3"><button type="button" class="btn btn--primary" data-act="quiz-start">إعادة الاختبار</button><a class="btn btn--secondary" href="#/browse">تصفح السور</a></div>';
      } else renderQuizQ();
    }
    else if (act === "khatma-days") { var di = $("#khDays"); if (di) { di.value = t.dataset.days; updateKhatma(); } }
    else if (act === "hifz-new") {
      var sn = +($("#hifzSurah") || {}).value || 112;
      $("#hifzBody").innerHTML = spinner();
      api("/surah/" + sn + "/quran-uthmani").then(function (d) {
        HIFZ.ayahs = d.ayahs.map(function (a) { return normAyah(a, sn); });
        HIFZ.hidden = HIFZ.ayahs[Math.floor(Math.random() * HIFZ.ayahs.length)].g;
        renderHifz(); toast("أخفينا آية واحدة — سمّعها من ذاكرتك ثم اكشفها");
      }).catch(function () { $("#hifzBody").innerHTML = '<div class="empty-box">تعذر تحميل السورة.</div>'; });
    }
    else if (act === "hifz-reveal") { HIFZ.hidden = null; renderHifz(); }
    else if (act === "hifz-showall") { HIFZ.hidden = null; renderHifz(); }
    else if (act === "radio-play") { var ri = +t.dataset.i; if (RADIOS && RADIOS[ri]) playRadio(RADIOS[ri].url, RADIOS[ri].name, RADIOS, ri); }
    else if (act === "car-play") { var cr = +($("#carReader") || {}).value || 0; CAR.surah = Player.surahNum || CAR.surah || 1; if (Player.mode && Player.surahNum === CAR.surah && !audio.paused) { audio.pause(); t.innerHTML = '<i class="fa-solid fa-play"></i> تشغيل'; } else if (Player.mode && Player.surahNum === CAR.surah) { audio.play(); t.innerHTML = '<i class="fa-solid fa-pause"></i> إيقاف'; } else { playSurah(cr, CAR.surah, {}); t.innerHTML = '<i class="fa-solid fa-pause"></i> إيقاف'; } }
    else if (act === "car-next") { CAR.surah = Math.min(114, (Player.surahNum || CAR.surah || 1) + 1); playSurah(+($("#carReader") || {}).value || 0, CAR.surah, {}); var cn = $("#carSurahName"); if (cn) cn.textContent = "سورة " + surahName(CAR.surah); }
    else if (act === "car-prev") { CAR.surah = Math.max(1, (Player.surahNum || CAR.surah || 1) - 1); playSurah(+($("#carReader") || {}).value || 0, CAR.surah, {}); var cp = $("#carSurahName"); if (cp) cp.textContent = "سورة " + surahName(CAR.surah); }
    else if (act === "del-saved") { var list = store.get(t.dataset.key, []).filter(function (x) { return x.g !== +t.dataset.g; }); store.set(t.dataset.key, list); viewAuth(); toast("تم الحذف"); }
    else if (act === "clear-bookmarks") { store.del("bookmarks"); viewAuth(); toast("تم مسح العلامات"); }
    else if (act === "clear-favorites") { store.del("favorites"); viewAuth(); toast("تم مسح المفضلة"); }
    else if (act === "reset-all") { if (confirm("سيتم حذف كل العلامات والمفضلة وموضع الوقوف. هل أنت متأكد؟")) { store.del("bookmarks"); store.del("favorites"); store.del("lastPos"); viewAuth(); toast("تمت إعادة التعيين"); } }
    else if (act === "install-app") { installApp(); }
    else if (act === "welcome-save") { var cb = $("#welcomeDisable"); if (cb && cb.checked) store.set("welcomeDone", true); closeGeneric(); toast(cb && cb.checked ? "تم الحفظ — لن تظهر الرسالة مجدداً" : "أهلاً بك في وِرْد"); }
  });
  function optsSeqChanged() { return false; }
  function refreshBookmarkMarks() { $$(".ayah").forEach(function (el) { el.classList.toggle("ayah-bookmarked", hasIn("bookmarks", +el.dataset.g)); }); }
  function copyText(txt) {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { toast("تم نسخ الآية"); }, function () { fallbackCopy(txt); });
    else fallbackCopy(txt);
  }
  function fallbackCopy(txt) {
    var ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); toast("تم نسخ الآية"); } catch (e) { toast("تعذر النسخ"); }
    document.body.removeChild(ta);
  }
  function shareText(txt) {
    if (navigator.share) navigator.share({ title: "وِرْد | القرآن الكريم", text: txt }).catch(function () {});
    else copyText(txt);
  }
  document.addEventListener("change", function (e) {
    var id = e.target.id;
    if (id === "playerReader" || id === "optReader" || id === "carReader") {
      var idx = +e.target.value; Player.readerIdx = idx; store.set("readerIdx", idx);
      if (Player.mode === "ayah" && Player.seq.length) { setSrcPlay(ayahUrl(D.READERS[idx], Player.seq[Player.seqIdx])); openBar($("#playerTitle").textContent, D.READERS[idx].name); }
      else if (Player.mode === "surah" && Player.surahNum) { setSrcPlay(surahUrl(D.READERS[idx], Player.surahNum)); }
      syncSelects();
    } else if (id === "playerSpeed" || id === "optSpeed") {
      $("#playerSpeed").value = e.target.value; var o = $("#optSpeed"); if (o) o.value = e.target.value;
      audio.playbackRate = parseFloat(e.target.value);
    } else if (id === "optRepeat") { $("#playerRepeat").value = e.target.value; }
    else if (id === "playerRepeat") { var orp = $("#optRepeat"); if (orp) orp.value = e.target.value; Player.repeatLeft = repeatTotal(); }
    else if (id === "rangeFrom" || id === "rangeTo") {
      if (!RD) return;
      var f = +($("#rangeFrom") || {}).value || 1, to = +($("#rangeTo") || {}).value || RD.to;
      if (f > to) { var tmp = f; f = to; to = tmp; }
      RD.from = f; RD.to = to; applyReading();
    } else if (id === "pauseOnOpen") { store.set("pauseOnOpen", e.target.checked); }
    else if (id === "keepAwakeToggle") { store.set("keepAwake", e.target.checked); if (e.target.checked) { requestWake(); toast("سيبقى إضاءة الشاشة مضيئة أثناء استخدام التطبيق"); } else releaseWake(); }
    else if (id === "tafsirEdition") loadTafsir(e.target.value);
  });
  document.addEventListener("input", function (e) {
    var f = e.target.dataset && e.target.dataset.filter;
    if (f === "home-surahs" || f === "browse") {
      var q = normalize(e.target.value);
      var grid = $(f === "browse" ? "#browseGrid" : "#homeSurahGrid");
      var empty = $(f === "browse" ? "#browseEmpty" : "#homeSurahEmpty");
      if (!grid) return;
      var shown = 0;
      $$(".surah-card", grid).forEach(function (card, idx) {
        var show = !q || normalize(surahName(idx + 1)).indexOf(q) >= 0 || String(idx + 1) === e.target.value.trim() || toAr(idx + 1) === e.target.value.trim();
        card.style.display = show ? "" : "none"; if (show) shown++;
      });
      if (empty) empty.classList.toggle("hidden", shown > 0);
    } else if (f === "readers") {
      var q2 = normalize(e.target.value), shown2 = 0;
      $$("[data-readername]").forEach(function (c) { var s = !q2 || c.dataset.readername.indexOf(q2) >= 0; c.style.display = s ? "" : "none"; if (s) shown2++; });
      var em = $("#readersEmpty"); if (em) em.classList.toggle("hidden", shown2 > 0);
    } else if (f === "reader-surahs") {
      var q3 = normalize(e.target.value);
      $$("[data-surahrow]").forEach(function (r) { r.style.display = !q3 || r.dataset.surahname.indexOf(q3) >= 0 || r.dataset.surahrow === e.target.value.trim() ? "" : "none"; });
    } else if (f === "radios") {
      renderRadios(e.target.value);
    }
    if (["khDays", "khDone", "khPerDay"].indexOf(e.target.id) >= 0) updateKhatma();
  });
  document.addEventListener("submit", function (e) {
    e.preventDefault();
    var form = e.target;
    if (form.id === "heroSearch") { var q = (form.q && form.q.value || "").trim(); location.hash = "#/search" + (q ? "/" + encodeURIComponent(q) : ""); }
    else if (form.id === "searchForm") { var q2 = $("#searchInput").value.trim(); location.hash = "#/search" + (q2 ? "/" + encodeURIComponent(q2) : ""); }
    else if (form.id === "gotoForm") { var v = parseInt($("#gotoNum").value, 10); if (v >= 1 && v <= 114) location.hash = "#/read-" + v; else toast("أدخل رقم سورة بين 1 و 114"); }
    else if (form.id === "gotoPageForm") { var pv = parseInt($("#gotoPageNum").value, 10); if (pv >= 1 && pv <= 604) location.hash = "#/page-" + pv; else toast("أدخل رقم صفحة بين 1 و 604"); }
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { closeAyah(); closeGeneric(); closeDrawer(); $("#siteHeader").classList.remove("mega-open"); }
  });

  /* ===== تثبيت التطبيق ===== */
  var deferredInstall = null;
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferredInstall = e; });
  function installApp() {
    if (deferredInstall) { deferredInstall.prompt(); deferredInstall.userChoice.then(function () { deferredInstall = null; }); }
    else toast("افتح قائمة المتصفح واختر «إضافة إلى الشاشة الرئيسية» للتثبيت");
  }

  /* ===== التوجيه ===== */
  function route() {
    closeDrawer(); $("#siteHeader").classList.remove("mega-open");
    var h = location.hash.replace(/^#\/?/, "");
    var parts = h.split("?");
    var seg = parts[0].split("/").filter(Boolean);
    var name = seg[0] || "";
    window.scrollTo({ top: 0 });
    if (name === "" || name === "home") viewHome();
    else if (name === "browse") viewBrowse();
    else if (name.indexOf("read-") === 0) viewReadSurah(parseInt(name.split("-")[1], 10));
    else if (name.indexOf("jaz-") === 0) viewRange("jaz", parseInt(name.split("-")[1], 10));
    else if (name.indexOf("page-") === 0) viewRange("page", parseInt(name.split("-")[1], 10));
    else if (name.indexOf("hizb-") === 0) viewRange("hizb", parseInt(name.split("-")[1], 10));
    else if (name === "juzz") viewJuzz();
    else if (name === "qpages") viewPages();
    else if (name === "hizb") viewHizb();
    else if (name === "list") viewReaders();
    else if (name === "reader") viewReader(parseInt(seg[1] || "0", 10));
    else if (name === "search") viewSearch(seg[1] ? decodeURIComponent(seg.slice(1).join("/")) : "");
    else if (D.COLLECTIONS[name]) viewCollection(name);
    else if (name === "topics") viewTopics();
    else if (name === "names") viewNames();
    else if (name === "quiz") viewQuiz();
    else if (name === "khatma") viewKhatma();
    else if (name === "hifz-test") viewHifz();
    else if (name === "live") viewLive();
    else if (name === "videos") viewLive();
    else if (name === "kids") viewKids();
    else if (name === "car") { CAR.surah = Player.surahNum || 1; viewCar(); }
    else if (name === "help") viewHelp();
    else if (name === "auth") viewAuth();
    else if (name === "apps") viewApps();
    else viewHome();
  }

  /* ===== إبقاء الشاشة مضيئة (منع الإعتام والإغلاق التلقائي) — مراقبة دورية وتشخيص ===== */
  var wakeSentinel = null;
  function wakeEnabled() { return store.get("keepAwake", true); }
  function wakePlugin() {
    try {
      var cap = window.Capacitor;
      if (cap && cap.Plugins && cap.Plugins.KeepAwake) return cap.Plugins.KeepAwake;
    } catch (e) {}
    return null;
  }
  function nativeKeepAwake(on) {
    var p = wakePlugin(); if (!p) return;
    try {
      var pr = on ? p.keepAwake() : p.allowSleep();
      if (pr && pr.catch) pr.catch(function () {});
    } catch (e) {}
  }
  function updateWakeStatus() {
    var el = $("#wakeStatus"); if (!el) return;
    if (!wakeEnabled()) { el.textContent = "حالة الشاشة: الإبقاء متوقف من الخيار أعلاه"; return; }
    var p = wakePlugin();
    if (p && p.isKeptAwake) {
      p.isKeptAwake().then(function (r) {
        el.textContent = (r && r.isKeptAwake)
          ? "حالة الشاشة: مفعّلة أصلياً ✓ — لن تُعتِم الشاشة ولن تُقفل تلقائياً"
          : "حالة الشاشة: جاري التفعيل…";
      }).catch(function () {
        el.textContent = wakeSentinel ? "حالة الشاشة: Wake Lock نشط ✓" : "حالة الشاشة: جاري المحاولة…";
      });
      return;
    }
    if (wakeSentinel) el.textContent = "حالة الشاشة: Wake Lock نشط ✓ — الشاشة ستبقى مضيئة";
    else if (navigator.wakeLock) el.textContent = "حالة الشاشة: بانتظار أول لمسة لتفعيل Wake Lock…";
    else el.textContent = "حالة الشاشة: غير مدعومة في هذا المتصفح ⚠️ — ثبّت تطبيق الهاتف (IPA/APK) لتعطيل قفل الشاشة نهائياً";
  }
  function requestWake() {
    if (!wakeEnabled()) return;
    nativeKeepAwake(true);
    if (navigator.wakeLock && !wakeSentinel && document.visibilityState === "visible") {
      navigator.wakeLock.request("screen").then(function (s) {
        wakeSentinel = s;
        s.addEventListener("release", function () { wakeSentinel = null; updateWakeStatus(); });
      }).catch(function () {});
    }
    updateWakeStatus();
  }
  function releaseWake() {
    nativeKeepAwake(false);
    if (wakeSentinel) { try { wakeSentinel.release(); } catch (e) {} wakeSentinel = null; }
    updateWakeStatus();
  }
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") requestWake();
    else if (wakeSentinel) { try { wakeSentinel.release(); } catch (e) {} wakeSentinel = null; updateWakeStatus(); }
  });
  window.addEventListener("focus", function () { requestWake(); });
  setInterval(function () {
    if (!wakeEnabled() || document.visibilityState !== "visible") return;
    var p = wakePlugin();
    if (p && p.isKeptAwake) {
      p.isKeptAwake().then(function (r) { if (!(r && r.isKeptAwake)) nativeKeepAwake(true); }).catch(function () { nativeKeepAwake(true); });
    } else requestWake();
    updateWakeStatus();
  }, 15000);

  /* ===== التهيئة ===== */
  function fillPlayerReaders() {
    var opts = D.READERS.map(function (r, i) { return '<option value="' + i + '"' + (i === Player.readerIdx ? " selected" : "") + ">" + esc(r.name) + "</option>"; }).join("");
    $("#playerReader").innerHTML = opts;
  }
  function init() {
    buildNav(); fillPlayerReaders();
    var qfs = store.get("qfs", 1.9); document.documentElement.style.setProperty("--qfs", qfs + "rem");
    applyThemeIcon();
    $("#themeBtn").addEventListener("click", toggleTheme);
    $("#drawerBtn")?.addEventListener("click", function () { toggleDrawer(true); });
    $("#drawerClose")?.addEventListener("click", closeDrawer);
    $("#drawerBackdrop")?.addEventListener("click", closeDrawer);
    $("#drawer")?.addEventListener("click", function (e) { if (e.target.closest("a")) closeDrawer(); });
    $("#megaBtn")?.addEventListener("click", function (e) { e.stopPropagation(); $("#siteHeader").classList.toggle("mega-open"); });
    $("#megaMenu")?.addEventListener("click", function (e) { if (e.target.closest("a")) $("#siteHeader").classList.remove("mega-open"); });
    document.addEventListener("click", function (e) { if (!e.target.closest("#siteHeader")) $("#siteHeader").classList.remove("mega-open"); });
    $("#bellBtn")?.addEventListener("click", showBell);
    $("#playerPlayPause").addEventListener("click", togglePlayPause);
    $("#playerNext").addEventListener("click", playerNext);
    $("#playerPrev").addEventListener("click", playerPrev);
    $("#playerStop").addEventListener("click", function () { stopAll(); });
    $("#playerClose").addEventListener("click", closeBar);
    $("#playerProgress").addEventListener("input", function () {
      if (audio.duration > 0 && Player.mode !== "radio") audio.currentTime = audio.duration * (parseFloat(this.value) / 100);
    });
    var st = $("#scrollTop");
    window.addEventListener("scroll", function () { st.classList.toggle("is-visible", window.scrollY > 300); }, { passive: true });
    st.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); });
    window.addEventListener("hashchange", route);
    route();
    requestWake();
    document.addEventListener("pointerdown", function () { requestWake(); });
    loadMeta().then(refreshMetaSpans);
    if (!store.get("welcomeDone", false)) setTimeout(showWelcome, 700);
    if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();

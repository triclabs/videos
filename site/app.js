// Tric Labs Videos: TV app.
// The Tizen app blocks inline scripts and inline styles. Keep all code in this file.
// This code uses old JavaScript syntax because the browser of a 2019 Tizen TV is Chromium 63.
(function () {
  var KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, ESC: 27, BACKSPACE: 8,
              BACK: 10009, PLAY_PAUSE: 10252, PLAY: 415, PAUSE: 19, STOP: 413 };
  var AVATAR_COLORS = ['hsl(239,84%,67%)', 'hsl(258,64%,67%)', 'hsl(271,76%,62%)', 'hsl(292,84%,61%)'];
  // Each press of left or right moves the video. Quick presses in sequence move it more.
  var SEEK_STEPS = [10, 10, 10, 10, 30, 30, 30, 30, 60];
  var SEEK_CHAIN_MS = 1200;

  var rows = [];          // [{ name, videos: [{ id, title }] }]
  var cols = [];          // the focused column of each row
  var row = 0;
  var zone = 'grid';      // 'grid', 'side' or 'top': the part of the home screen with the focus.
                          // 'top' is the account button at the top right.
  var player = null;
  var apiReady = false;
  var pending = null;     // the video to open when the YouTube API is ready
  var current = null;     // the video in the player
  var currentChannel = '';
  var menuOpen = false;
  var menuIndex = 0;
  var menuZone = 'bar';   // 'bar' or 'buttons': the part of the controls with the focus
  var guardTimer = null;
  var barTimer = null;
  var barHideTimer = null;
  var seekTarget = null;  // the time that the last seek asked for
  var seekTime = 0;       // when the last seek occurred
  var seekCount = 0;      // the number of quick seeks in sequence
  var captionsOn = false; // the subtitles are off until the user turns them on in the pause menu
  try { captionsOn = window.localStorage.getItem('captions') === 'on'; } catch (err) {}
  var timers = {};
  // Touch mode: the layout for a phone. The CSS has the rules under "body.touch".
  var touch = false;
  var touchSeen = false;   // the user touched the screen
  var modeSet = false;
  var thumbObserver = null;
  var tipEl = document.getElementById('tip');
  var tipTv = tipEl.innerHTML;
  var listTime = 0;       // when the video list loaded
  // The Google login page for YouTube. After the login, Google goes to a page with only one video.
  var LOGIN_URL = 'https://accounts.google.com/ServiceLogin?service=youtube&uilel=3&passive=true&hl=pt-BR&continue=' +
    encodeURIComponent('https://www.youtube.com/signin?action_handle_signin=true&app=desktop&hl=pt&next=' +
      encodeURIComponent('/embed/aqz-KE-bpKQ'));
  // The Google page that removes the login from this app.
  var LOGOUT_URL = 'https://accounts.google.com/Logout?hl=pt-BR&continue=' +
    encodeURIComponent('https://www.youtube.com/embed/aqz-KE-bpKQ');
  var parentIndex = 0;

  var rowsEl = document.getElementById('rows');
  var sideEl = document.getElementById('side-list');
  var stage = document.getElementById('stage');
  var menu = document.getElementById('menu');
  var buttons = menu.querySelectorAll('.btn');
  var debugBox = document.getElementById('debug');
  var debugOn = location.search.indexOf('debug') !== -1;

  // ---- Diagnosis ----
  // With "?debug" in the address, each line shows on the screen and goes to the server log.
  function debug(text) {
    if (!debugOn) { return; }
    try { new Image().src = 'log?' + encodeURIComponent(text); } catch (err) {}
    debugBox.className = 'on';
    debugBox.textContent += text + '\n';
  }
  window.onerror = function (m, src, line) { debug('ERRO JS: ' + m + ' @' + line); };
  debug('inicio ' + navigator.userAgent);

  function flash(id, text, ms) {
    var el = document.getElementById(id);
    if (text !== null) { el.textContent = text; }
    el.className = 'on';
    clearTimeout(timers[id]);
    timers[id] = setTimeout(function () { el.className = ''; }, ms);
  }
  function showMessage(text) { flash('msg', text, 5000); }

  // ---- Text helpers ----
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  function ago(iso) {
    var then = new Date(iso).getTime();
    if (!iso || isNaN(then)) { return ''; }
    var days = Math.floor((new Date().getTime() - then) / 86400000);
    if (days < 1) { return 'hoje'; }
    if (days < 7) { return 'há ' + plural(days, 'dia', 'dias'); }
    if (days < 30) { return 'há ' + plural(Math.floor(days / 7), 'semana', 'semanas'); }
    if (days < 365) { return 'há ' + plural(Math.floor(days / 30), 'mês', 'meses'); }
    return 'há ' + plural(Math.floor(days / 365), 'ano', 'anos');
  }

  function viewsText(n) {
    if (typeof n !== 'number') { return ''; }
    if (n >= 1000000) { return String(Math.round(n / 100000) / 10).replace('.', ',') + ' mi de visualizações'; }
    if (n >= 1000) { return Math.round(n / 1000) + ' mil visualizações'; }
    return plural(n, 'visualização', 'visualizações');
  }

  function setAvatar(el, r) {
    if (rows[r].avatar) { el.style.backgroundImage = 'url(' + rows[r].avatar + ')'; }
    else {
      el.style.backgroundColor = AVATAR_COLORS[r % AVATAR_COLORS.length];
      el.textContent = (rows[r].name || '?').charAt(0).toUpperCase();
    }
  }

  // ---- Home ----
  function render() {
    rowsEl.innerHTML = '';
    sideEl.innerHTML = '';
    cols = [];
    for (var r = 0; r < rows.length; r++) {
      cols.push(0);

      var item = document.createElement('div');
      item.className = 'side-item';
      var itemAvatar = document.createElement('div');
      itemAvatar.className = 'avatar';
      setAvatar(itemAvatar, r);
      var itemLabel = document.createElement('div');
      itemLabel.className = 'label';
      itemLabel.textContent = rows[r].name;
      item.appendChild(itemAvatar);
      item.appendChild(itemLabel);
      item.onclick = (function (rr) {
        return function () { row = rr; zone = 'grid'; update(); if (touch) { scrollToRow(rr); } };
      })(r);
      sideEl.appendChild(item);
      var rowEl = document.createElement('div');
      rowEl.className = 'row';

      var head = document.createElement('div');
      head.className = 'row-head';
      var name = document.createElement('div');
      name.className = 'row-name';
      name.textContent = rows[r].name;
      head.appendChild(name);

      var track = document.createElement('div');
      track.className = 'track';
      for (var c = 0; c < rows[r].videos.length; c++) {
        var video = rows[r].videos[c];
        var card = document.createElement('div');
        card.className = 'card';
        var thumb = document.createElement('div');
        thumb.className = 'thumb';
        thumb.setAttribute('data-id', video.id);
        if (thumbObserver) { thumbObserver.observe(thumb); }
        var title = document.createElement('div');
        title.className = 'name';
        title.textContent = video.title || '';
        var meta = document.createElement('div');
        meta.className = 'meta';
        var parts = [viewsText(video.views), ago(video.published)];
        meta.textContent = parts[0] && parts[1] ? parts[0] + ' · ' + parts[1] : parts[0] || parts[1];
        card.appendChild(thumb);
        card.appendChild(title);
        card.appendChild(meta);
        card.onclick = (function (rr, cc) {
          return function () { row = rr; cols[rr] = cc; zone = 'grid'; update(); openVideo(); };
        })(r, c);
        track.appendChild(card);
      }
      rowEl.appendChild(head);
      rowEl.appendChild(track);
      rowsEl.appendChild(rowEl);
    }
    row = 0;
    zone = 'grid';
    update();
  }

  function scrollToRow(r) {
    var rowEls = rowsEl.children;
    if (rowEls[r]) { document.getElementById('viewport').scrollTop = rowEls[r].offsetTop - rowEls[0].offsetTop; }
  }

  // Selects the TV layout or the touch layout. Returns true when the layout changed.
  function setMode() {
    var now = touchSeen || window.innerWidth <= 1000 || window.innerHeight > window.innerWidth;
    if (modeSet && now === touch) { return false; }
    touch = now;
    modeSet = true;
    document.body.className = touch ? 'touch' : '';
    tipEl.innerHTML = touch ? 'Toque no vídeo para ver os controles' : tipTv;
    if (thumbObserver) { thumbObserver.disconnect(); thumbObserver = null; }
    if (touch && window.IntersectionObserver) {
      thumbObserver = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].isIntersecting) {
            thumbObserver.unobserve(entries[i].target);
            loadThumb(entries[i].target);
          }
        }
      }, { rootMargin: '300px' });
    }
    return true;
  }

  function loadThumb(thumb) {
    var id = thumb.getAttribute('data-id');
    if (!id) { return; }
    thumb.removeAttribute('data-id');
    var base = 'https://i.ytimg.com/vi/' + encodeURIComponent(id) + '/';
    // "hqdefault" exists for all videos. "hq720" is sharper, but old videos do not have it.
    // For a missing picture, YouTube sends a small grey image of 120 pixels. Do not use that image.
    thumb.style.backgroundImage = 'url(' + base + 'hqdefault.jpg)';
    var sharp = new Image();
    sharp.onload = function () {
      if (sharp.naturalWidth > 200) { thumb.style.backgroundImage = 'url(' + base + 'hq720.jpg)'; }
    };
    sharp.src = base + 'hq720.jpg';
  }

  function update() {
    if (!rows.length) { return; }
    var rowEls = rowsEl.children;
    for (var r = 0; r < rowEls.length; r++) {
      rowEls[r].className = r === row ? 'row active' : 'row';
      var track = rowEls[r].lastChild;
      var cards = track.children;
      for (var c = 0; c < cards.length; c++) {
        cards[c].className = (zone === 'grid' && r === row && c === cols[r]) ? 'card focus' : 'card';
      }
      // Load the pictures only for the cards near the focus. A playlist can have 100 videos.
      // In touch mode, an observer loads each picture when the card comes near the screen.
      for (var n = Math.max(0, cols[r] - 2); !thumbObserver && n < cards.length && n <= cols[r] + 7; n++) {
        loadThumb(cards[n].firstChild);
      }
      // Keep the focused card on the screen. The card before it stays partly visible.
      var focused = cards[cols[r]];
      var shift = 0;
      if (cols[r] > 0 && focused) { shift = focused.offsetLeft - cards[0].offsetLeft - focused.offsetWidth * 0.18; }
      // In touch mode, the browser scrolls the lists. The TV mode moves them with the focus.
      track.style.transform = touch ? '' : 'translateX(' + (-shift) + 'px)';
    }
    rowsEl.style.transform = touch ? '' : 'translateY(' + (-(rowEls[row].offsetTop - rowEls[0].offsetTop)) + 'px)';
    var items = sideEl.children;
    for (var i = 0; i < items.length; i++) {
      items[i].className = 'side-item' + (i === row ? (zone === 'side' ? ' focus' : ' current') : '');
    }
    paintAccount();
  }

  function move(dRow, dCol) {
    if (!rows.length) { return; }
    // The account button is above the first row. The down key goes back to the videos.
    if (zone === 'top') {
      if (dRow > 0) { zone = 'grid'; }
      update();
      return;
    }
    if (zone === 'grid' && dRow < 0 && row === 0) { zone = 'top'; update(); return; }
    if (dRow) { row = Math.max(0, Math.min(rows.length - 1, row + dRow)); }
    if (dCol && zone === 'side') {
      if (dCol > 0) { zone = 'grid'; }
    } else if (dCol) {
      // Left on the first card moves the focus to the side menu.
      if (dCol < 0 && cols[row] === 0) { zone = 'side'; }
      else { cols[row] = Math.max(0, Math.min(rows[row].videos.length - 1, cols[row] + dCol)); }
    }
    update();
  }

  // ---- Player ----
  function isOpen() { return stage.className.indexOf('on') === 0; }

  function openVideo() {
    current = rows[row].videos[cols[row]];
    currentChannel = rows[row].name;
    if (!current) { return; }
    stage.className = 'on';
    setMenu(false);
    if (!apiReady) { pending = current; showMessage('Carregando…'); return; }
    createPlayer(current.id);
  }

  function createPlayer(id) {
    debug('abre ' + id);
    player = new YT.Player('player', {
      width: '100%', height: '100%', videoId: id,
      playerVars: { autoplay: 1, controls: 0, rel: 0, fs: 0, disablekb: 1,
                    iv_load_policy: 3, modestbranding: 1, playsinline: 1, hl: 'pt-BR', cc_load_policy: 0 },
      events: {
        onReady: function (e) {
          applyCaptions();
          e.target.playVideo();
          keepFocus();
          flash('tip', null, 6000);
          showBar(6000);
          // A phone can refuse a video that starts with sound. Then start it without sound and show a button.
          clearTimeout(timers.sound);
          timers.sound = setTimeout(function () {
            var state = call('getPlayerState');
            if (touch && isOpen() && !menuOpen && state !== 1 && state !== 3) {
              call('mute');
              call('playVideo');
              document.getElementById('unmute').className = 'on';
            }
          }, 2500);
        },
        onApiChange: applyCaptions,
        onStateChange: function (e) {
          debug('estado ' + e.data);
          if (e.data === YT.PlayerState.PLAYING) { applyCaptions(); }
          // At the end, go back to the home screen. Then YouTube cannot show other videos.
          if (e.data === YT.PlayerState.ENDED) { closeVideo(); }
        },
        onError: function (e) {
          debug('erro do YouTube ' + e.data);
          closeVideo();
          showMessage('Este vídeo não abriu (erro ' + e.data + ').');
        }
      }
    });
    // The YouTube frame must not hold the keyboard focus. If it does, the remote control keys do not reach this page.
    clearInterval(guardTimer);
    guardTimer = setInterval(keepFocus, 400);
  }

  // YouTube can turn the subtitles on by itself. This function applies the choice of the user.
  // The subtitle module has the name "captions" in the current player and "cc" in the old player.
  function applyCaptions() {
    if (captionsOn) {
      call('loadModule', 'captions');
      call('setOption', 'captions', 'track', { languageCode: 'pt' });
    } else {
      call('unloadModule', 'captions');
      call('unloadModule', 'cc');
    }
  }

  function paintCaptions() {
    document.getElementById('captions-label').textContent = 'Legenda: ' + (captionsOn ? 'ligada' : 'desligada');
  }

  function toggleCaptions() {
    captionsOn = !captionsOn;
    try { window.localStorage.setItem('captions', captionsOn ? 'on' : 'off'); } catch (err) {}
    paintCaptions();
    applyCaptions();
  }

  function keepFocus() {
    var active = document.activeElement;
    if (active && active.tagName === 'IFRAME') {
      active.blur();
      window.focus();
    }
    var frame = stage.querySelector('iframe');
    if (frame && frame.getAttribute('tabindex') !== '-1') { frame.setAttribute('tabindex', '-1'); }
  }

  function closeVideo() {
    debug('fecha');
    clearInterval(guardTimer);
    clearTimeout(timers.sound);
    document.getElementById('unmute').className = '';
    hideBar();
    seekTarget = null;
    var old = player;
    player = null;
    pending = null;
    current = null;
    setMenu(false);
    stage.className = '';
    hideBar();
    document.getElementById('tip').className = '';
    if (old && old.destroy) { try { old.destroy(); } catch (err) { debug('destroy: ' + err); } }
    // Remove what remains of the old player. Make a new element for the next video.
    var leftovers = stage.querySelectorAll('iframe, #player');
    for (var i = 0; i < leftovers.length; i++) { leftovers[i].parentNode.removeChild(leftovers[i]); }
    var div = document.createElement('div');
    div.id = 'player';
    stage.insertBefore(div, stage.firstChild);
    window.focus();
    setTimeout(refresh, 1500);
  }

  function call(name, arg1, arg2, arg3) {
    if (!player || typeof player[name] !== 'function') { return undefined; }
    try { return player[name](arg1, arg2, arg3); } catch (err) { debug(name + ': ' + err); return undefined; }
  }

  function seek(direction) {
    var stamp = new Date().getTime();
    var chained = seekTarget !== null && stamp - seekTime < SEEK_CHAIN_MS;
    var from = chained ? seekTarget : call('getCurrentTime');
    if (typeof from !== 'number') { return; }
    seekCount = chained ? seekCount + 1 : 0;
    var step = SEEK_STEPS[Math.min(seekCount, SEEK_STEPS.length - 1)];
    var total = call('getDuration') || 0;
    var target = Math.max(0, from + direction * step);
    if (total > 0) { target = Math.min(target, total - 1); }
    seekTarget = target;
    seekTime = stamp;
    call('seekTo', target, true);
    flash('seek', (direction > 0 ? '+' : '−') + step + ' s', 900);
    // With the controls open, the bar stays on the screen.
    showBar(menuOpen ? 0 : 3500);
  }

  // ---- Progress bar ----
  function clock(seconds) {
    seconds = Math.max(0, Math.floor(seconds));
    var h = Math.floor(seconds / 3600);
    var m = Math.floor((seconds % 3600) / 60);
    var s = seconds % 60;
    return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function paintBar() {
    var total = call('getDuration') || 0;
    var now = call('getCurrentTime') || 0;
    // Just after a seek, the player can still report the old time. Show the requested time.
    if (seekTarget !== null && new Date().getTime() - seekTime < SEEK_CHAIN_MS) { now = seekTarget; }
    document.getElementById('bar-now').textContent = clock(now);
    document.getElementById('bar-total').textContent = clock(total);
    document.getElementById('bar-fill').style.width = (total > 0 ? Math.min(100, now / total * 100) : 0) + '%';
  }

  // Shows the bar. With "ms", the bar hides after that time. Without "ms", the bar stays.
  function showBar(ms) {
    paintBar();
    document.getElementById('bar').className = 'on';
    clearInterval(barTimer);
    barTimer = setInterval(paintBar, 500);
    clearTimeout(barHideTimer);
    if (ms) { barHideTimer = setTimeout(hideBar, ms); }
  }

  function hideBar() {
    clearInterval(barTimer);
    clearTimeout(barHideTimer);
    document.getElementById('bar').className = '';
  }

  // ---- Pause menu ----
  function setMenu(open) {
    var wasOpen = menuOpen;
    menuOpen = open;
    menu.className = open ? 'on' : '';
    stage.className = !isOpen() ? '' : (open ? 'on controls' : 'on');
    // The bar stays on the screen while the menu is open.
    if (open) { showBar(0); } else if (wasOpen) { showBar(2500); }
    if (open) {
      menuIndex = 0;
      menuZone = 'bar';
      document.getElementById('menu-title').textContent = current ? current.title : '';
      document.getElementById('menu-channel').textContent = currentChannel;
      document.getElementById('tip').className = '';
      paintCaptions();
      paintMenu();
    }
  }

  function paintMenu() {
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].className = (menuZone === 'buttons' && i === menuIndex) ? 'btn focus' : 'btn';
    }
    var bar = document.getElementById('bar');
    bar.className = bar.className.indexOf('on') === -1 ? '' : (menuOpen && menuZone === 'bar' ? 'on focus' : 'on');
    document.getElementById('menu-hint').textContent = menuZone === 'bar'
      ? '◀ ▶ move o vídeo  ·  OK continua  ·  ▼ mais opções'
      : '▲ volta para a barra';
  }

  function pauseWithMenu() { call('pauseVideo'); setMenu(true); }

  function runAction(action) {
    if (action === 'home') { closeVideo(); return; }
    // The subtitle button changes the setting and keeps the menu open.
    if (action === 'captions') { toggleCaptions(); return; }
    if (action === 'restart') { call('seekTo', 0, true); }
    setMenu(false);
    call('playVideo');
  }

  for (var b = 0; b < buttons.length; b++) {
    buttons[b].onclick = (function (i) {
      return function (e) { menuIndex = i; menuZone = 'buttons'; paintMenu(); runAction(buttons[i].getAttribute('data-action')); e.stopPropagation(); };
    })(b);
  }
  document.getElementById('shield').onclick = function () { if (!menuOpen) { pauseWithMenu(); } };

  // ---- Touch and mouse ----
  // A touch on the empty part of the controls continues the video.
  menu.onclick = function (e) { if (e.target === menu) { runAction('resume'); } };

  document.getElementById('unmute').onclick = function (e) {
    call('unMute');
    call('setVolume', 100);
    this.className = '';
    e.stopPropagation();
  };

  // A touch on the progress bar moves the video to that point.
  document.getElementById('bar-track').onclick = function (e) {
    var box = this.getBoundingClientRect();
    var total = call('getDuration') || 0;
    if (!total || !box.width) { return; }
    var target = Math.max(0, Math.min(total - 1, (e.clientX - box.left) / box.width * total));
    seekTarget = target;
    seekTime = new Date().getTime();
    call('seekTo', target, true);
    showBar(menuOpen ? 0 : 3500);
    paintMenu();
    e.stopPropagation();
  };

  window.onYouTubeIframeAPIReady = function () {
    apiReady = true;
    debug('API do YouTube pronta');
    if (pending && isOpen()) { createPlayer(pending.id); pending = null; }
  };

  // ---- Account state ----
  // The app cannot read the cookies of Google. This check asks Google for a small picture
  // through the login address. Google sends the picture only when the TV has a login.
  var ACCOUNT_CHECK_URL = 'https://accounts.google.com/ServiceLogin?service=youtube&passive=true&continue=' +
    encodeURIComponent('https://www.youtube.com/favicon.ico');
  var accountIn = null; // true, false, or null when the check did not finish

  function paintAccount() {
    var el = document.getElementById('account');
    var cls = (accountIn ? 'in' : '') + (zone === 'top' ? ' focus' : '');
    el.className = cls.replace(/^ /, '');
    document.getElementById('account-ico').textContent = accountIn ? '✓' : '▶';
    document.getElementById('account-label').textContent = accountIn ? 'Conta conectada' : 'Entrar no YouTube';
    var status = document.getElementById('parent-status');
    status.className = accountIn ? 'in' : '';
    status.textContent = accountIn === null ? 'Verificando a conta…'
      : (accountIn ? '✓ Esta TV está conectada a uma conta Google' : 'Esta TV não está conectada a uma conta');
  }

  function checkAccount() {
    var probe = new Image();
    probe.onload = function () { accountIn = true; paintAccount(); };
    probe.onerror = function () { accountIn = false; paintAccount(); };
    probe.src = ACCOUNT_CHECK_URL + '&t=' + new Date().getTime();
  }

  // ---- Screen for parents ----
  var parentEl = document.getElementById('parent');
  var parentButtons = parentEl.querySelectorAll('.btn');

  function parentOpen() { return parentEl.className === 'on'; }

  function paintParent() {
    for (var i = 0; i < parentButtons.length; i++) {
      parentButtons[i].className = i === parentIndex ? 'btn focus' : 'btn';
    }
  }

  function setParent(open) {
    parentEl.className = open ? 'on' : '';
    parentIndex = parentButtons.length - 1; // the focus starts on "Fechar"
    if (open) { paintAccount(); checkAccount(); }
    if (open) { paintParent(); }
  }

  function runParent(action) {
    if (action === 'login') { window.location.href = LOGIN_URL; return; }
    if (action === 'logout') { window.location.href = LOGOUT_URL; return; }
    setParent(false);
  }

  function onParentKey(k) {
    if (k === KEY.LEFT) { parentIndex = Math.max(0, parentIndex - 1); paintParent(); }
    else if (k === KEY.RIGHT) { parentIndex = Math.min(parentButtons.length - 1, parentIndex + 1); paintParent(); }
    else if (k === KEY.ENTER) { runParent(parentButtons[parentIndex].getAttribute('data-action')); }
    else if (k === KEY.BACK || k === KEY.ESC || k === KEY.BACKSPACE) { setParent(false); }
  }

  document.getElementById('account').onclick = function () { setParent(true); };

  for (var pb = 0; pb < parentButtons.length; pb++) {
    parentButtons[pb].onclick = (function (i) {
      return function () { runParent(parentButtons[i].getAttribute('data-action')); };
    })(pb);
  }

  // ---- Remote control ----
  function onPlayerKey(k) {
    if (k === KEY.BACK || k === KEY.ESC || k === KEY.BACKSPACE || k === KEY.STOP) {
      // In the menu, Back goes to the home screen too. One key always leaves the video.
      closeVideo();
    } else if (menuOpen && (k === KEY.PLAY || k === KEY.PLAY_PAUSE)) {
      runAction('resume');
    } else if (menuOpen && menuZone === 'bar') {
      // On the bar, left and right move the video. The video stays paused.
      if (k === KEY.LEFT) { seek(-1); paintMenu(); }
      else if (k === KEY.RIGHT) { seek(1); paintMenu(); }
      else if (k === KEY.DOWN) { menuZone = 'buttons'; paintMenu(); }
      else if (k === KEY.ENTER) { runAction('resume'); }
    } else if (menuOpen) {
      if (k === KEY.LEFT) { menuIndex = Math.max(0, menuIndex - 1); paintMenu(); }
      else if (k === KEY.RIGHT) { menuIndex = Math.min(buttons.length - 1, menuIndex + 1); paintMenu(); }
      else if (k === KEY.UP) { menuZone = 'bar'; paintMenu(); }
      else if (k === KEY.ENTER) { runAction(buttons[menuIndex].getAttribute('data-action')); }
    } else {
      if (k === KEY.ENTER || k === KEY.PLAY_PAUSE || k === KEY.PAUSE || k === KEY.DOWN || k === KEY.UP) { pauseWithMenu(); }
      else if (k === KEY.RIGHT) { seek(1); }
      else if (k === KEY.LEFT) { seek(-1); }
    }
  }

  document.addEventListener('keydown', function (e) {
    var k = e.keyCode;
    debug('tecla ' + k);
    if (isOpen()) { onPlayerKey(k); e.preventDefault(); return; }
    if (parentOpen()) { onParentKey(k); e.preventDefault(); return; }
    if (k === KEY.LEFT) { move(0, -1); }
    else if (k === KEY.RIGHT) { move(0, 1); }
    else if (k === KEY.UP) { move(-1, 0); }
    else if (k === KEY.DOWN) { move(1, 0); }
    else if (k === KEY.ENTER) {
      if (zone === 'top') { setParent(true); }
      else if (zone === 'side') { zone = 'grid'; update(); }
      else { openVideo(); }
    }
    else if (k === KEY.BACK) { /* On the home screen, Back does nothing. The app stays open. */ }
    else { return; }
    e.preventDefault();
  });

  // The Tizen app must register the media keys. A normal browser ignores this block.
  try {
    if (window.tizen && tizen.tvinputdevice) {
      tizen.tvinputdevice.registerKeyBatch(['MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaStop']);
    }
  } catch (err) { debug('teclas de mídia: ' + err); }

  // ---- Load the list ----
  function load(keepFocusPosition) {
    var xhr = new XMLHttpRequest();
    xhr.open('GET', 'videos.json?t=' + new Date().getTime());
    xhr.onload = function () {
      try {
        var data = JSON.parse(xhr.responseText);
        var oldRow = row;
        var oldCols = cols;
        var oldZone = zone;
        rows = data.rows || [];
        listTime = new Date().getTime();
        if (data.title) { document.title = data.title; }
        render();
        // After a refresh, put the focus back where it was.
        if (keepFocusPosition && rows.length) {
          row = Math.min(oldRow, rows.length - 1);
          for (var r = 0; r < rows.length; r++) {
            cols[r] = Math.min(oldCols[r] || 0, rows[r].videos.length - 1);
          }
          zone = oldZone;
          update();
        }
        if (!rows.length) { showMessage('A lista de vídeos está vazia.'); }
        debug('lista: ' + rows.length + ' canais');
      } catch (err) { showMessage('A lista de vídeos tem um erro.'); debug(String(err)); }
    };
    xhr.onerror = function () { showMessage('A lista de vídeos não carregou.'); };
    xhr.send();
  }
  setMode();
  load(false);
  checkAccount();
  window.addEventListener('resize', function () {
    if (setMode() && rows.length) { render(); } else { update(); }
  });
  document.addEventListener('touchstart', function () {
    if (touchSeen) { return; }
    touchSeen = true;
    if (setMode() && rows.length) { render(); }
  });

  // ---- Self update ----
  // A TV can keep the app open for days. The app looks for a new release and a new list by itself.
  // It does this only on the home screen. It does not interrupt a video.
  var REFRESH_MS = 10 * 60 * 1000;
  var ownScript = document.querySelector('script[src*="app.js"]');
  var ownVersion = ownScript && /[?&]v=([a-f0-9]+)/.exec(ownScript.src);
  ownVersion = ownVersion ? ownVersion[1] : null; // a local server has no version

  function refresh() {
    if (isOpen() || parentOpen()) { return; }
    checkAccount();
    var stale = new Date().getTime() - listTime > REFRESH_MS;
    if (!ownVersion) { if (stale) { load(true); } return; }
    var xhr = new XMLHttpRequest();
    xhr.open('GET', 'index.html?t=' + new Date().getTime());
    xhr.onload = function () {
      if (isOpen() || parentOpen()) { return; }
      var found = /app\.js\?v=([a-f0-9]+)/.exec(xhr.responseText);
      if (found && found[1] !== ownVersion) {
        // A new release exists. Load the page again, without the old copy that the TV keeps.
        window.location.replace('index.html?t=' + new Date().getTime());
      } else if (stale) {
        load(true);
      }
    };
    xhr.send();
  }

  setInterval(refresh, REFRESH_MS);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { refresh(); } });

  var tag = document.createElement('script');
  tag.src = 'https://www.youtube.com/iframe_api';
  tag.onerror = function () { showMessage('O YouTube não carregou.'); };
  document.head.appendChild(tag);
})();

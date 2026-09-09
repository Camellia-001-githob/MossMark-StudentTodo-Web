/* =========================================================
   可视化调整编辑器（仅 editor.html 加载）
   用法：点选页面任意元素 → 拖动移动 / 右下角拉手缩放 / 方向键微调
         按 Esc 或 PageUp 选中上一级（父元素）
   调整自动保存在浏览器本地；点「导出 CSS」把结果发给 Claude 回写正式代码
   ========================================================= */
(function () {
  'use strict';

  var KEY = 'mossmark-editor-v2';
  var state = {};
  try { state = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { state = {}; }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* 忽略 */ } }

  document.body.classList.add('__editing');

  // ---------- 选择器生成：为任意元素生成可回写的 CSS 选择器 ----------
  function selectorFor(el) {
    if (el.id) return '#' + el.id;
    var parts = [];
    var node = el;
    while (node && node.tagName !== 'BODY' && node !== document.body) {
      if (node.id) { parts.unshift('#' + node.id); break; }
      var tag = node.tagName.toLowerCase();
      var idx = 1, sib = node;
      while ((sib = sib.previousElementSibling)) {
        if (sib.tagName === node.tagName) idx++;
      }
      parts.unshift(tag + ':nth-of-type(' + idx + ')');
      node = node.parentNode;
    }
    return 'body > ' + parts.join(' > ');
  }

  function labelFor(el) {
    var tag = el.tagName.toLowerCase();
    var cls = (typeof el.className === 'string' && el.className)
      ? '.' + el.className.trim().split(/\s+/).join('.')
      : '';
    return tag + cls;
  }

  function applyState(el, s) {
    if (!el || !s) return;
    el.style.transform = 'translate(' + (s.dx || 0) + 'px,' + (s.dy || 0) + 'px)';
    if (s.w) el.style.width = s.w + 'px';
    if (s.h) el.style.height = s.h + 'px';
  }

  // 载入已保存的调整
  Object.keys(state).forEach(function (key) {
    var el = document.querySelector(key);
    if (el) applyState(el, state[key]);
  });

  // ---------- 工具条 / 状态栏 / 拉手 ----------
  var bar = document.createElement('div');
  bar.className = 'ed-bar';
  bar.innerHTML = '<b>编辑模式</b>' +
    '<span class="ed-hint">点选任意元素 · 拖动移动 · 右下角拉手缩放 · 方向键微调（Shift=10px） · Esc 选上一级</span>' +
    '<button data-act="export">导出 CSS</button>' +
    '<button data-act="reset" class="ed-ghost">重置所选</button>' +
    '<button data-act="clear" class="ed-ghost">清空全部</button>';
  document.body.appendChild(bar);

  var hud = document.createElement('div');
  hud.className = 'ed-hud';
  hud.textContent = '未选中元素';
  document.body.appendChild(hud);

  var handle = document.createElement('div');
  handle.className = 'ed-handle';
  document.body.appendChild(handle);

  var sel = null, drag = null;

  function isEditableTarget(el) {
    return el &&
      el !== document.body && el !== document.documentElement &&
      !el.closest('.ed-bar') && !el.closest('.ed-modal') && el !== handle;
  }

  function select(el) {
    if (!isEditableTarget(el)) return;
    if (hoverEl) { hoverEl.classList.remove('__ed-hover'); hoverEl = null; }
    if (sel) sel.classList.remove('__ed-sel');
    sel = el;
    sel.classList.add('__ed-sel');
    positionHandle();
    updateHud();
  }

  function selectParent() {
    if (!sel || !sel.parentNode) return;
    var p = sel.parentNode;
    if (p === document.body || p === document.documentElement) { deselect(); return; }
    select(p);
  }

  function deselect() {
    if (sel) sel.classList.remove('__ed-sel');
    sel = null;
    handle.style.display = 'none';
    hud.textContent = '未选中元素';
  }

  function positionHandle() {
    if (!sel || sel.ownerSVGElement) { handle.style.display = 'none'; return; }
    var r = sel.getBoundingClientRect();
    handle.style.display = 'block';
    handle.style.left = (r.right - 9) + 'px';
    handle.style.top = (r.bottom - 9) + 'px';
  }

  function updateHud() {
    if (!sel) return;
    var s = state[selectorFor(sel)] || {};
    var r = sel.getBoundingClientRect();
    hud.textContent = labelFor(sel) +
      ' · 位移 x:' + (s.dx || 0) + ' y:' + (s.dy || 0) +
      ' · 宽 ' + Math.round(s.w || r.width) + 'px' +
      ' · 高 ' + Math.round(s.h || r.height) + 'px';
  }

  window.addEventListener('scroll', positionHandle, true);
  window.addEventListener('resize', positionHandle);

  // ---------- 悬停高亮 ----------
  var hoverEl = null;
  document.addEventListener('mouseover', function (ev) {
    var t = isEditableTarget(ev.target) ? ev.target : null;
    if (hoverEl === t) return;
    if (hoverEl) hoverEl.classList.remove('__ed-hover');
    hoverEl = t;
    if (hoverEl && hoverEl !== sel) hoverEl.classList.add('__ed-hover');
  });

  // ---------- 点选 / 工具条动作 ----------
  document.addEventListener('click', function (ev) {
    var btn = ev.target.closest ? ev.target.closest('.ed-bar button') : null;
    if (btn) { act(btn.getAttribute('data-act')); return; }
    if (ev.target.closest('.ed-modal')) return;
    if (ev.target === handle) return;
    if (!isEditableTarget(ev.target)) { deselect(); return; }
    ev.preventDefault();
    ev.stopPropagation();
    select(ev.target);
  }, true);

  function act(a) {
    if (a === 'export') { openExport(); return; }
    if (a === 'reset' && sel) {
      delete state[selectorFor(sel)]; persist();
      sel.style.transform = ''; sel.style.width = ''; sel.style.height = '';
      updateHud(); return;
    }
    if (a === 'clear') {
      state = {}; persist();
      location.reload(); // 刷新以清掉所有已应用的内联样式
    }
  }

  // ---------- 拖动 / 缩放 ----------
  document.addEventListener('pointerdown', function (ev) {
    if (ev.target === handle) { startResize(ev); return; }
    if (!isEditableTarget(ev.target)) return;
    if (!sel || !sel.contains(ev.target)) return; // 先单击选中，再拖动
    ev.preventDefault();
    var key = selectorFor(sel);
    var s = state[key] = state[key] || {};
    drag = { sx: ev.clientX, sy: ev.clientY, dx0: s.dx || 0, dy0: s.dy || 0 };
    try { sel.setPointerCapture(ev.pointerId); } catch (e) { /* 忽略 */ }
  });

  function startResize(ev) {
    if (!sel || sel.ownerSVGElement) return;
    ev.preventDefault(); ev.stopPropagation();
    var r = sel.getBoundingClientRect();
    state[selectorFor(sel)] = state[selectorFor(sel)] || {};
    drag = { mode: 'resize', sx: ev.clientX, sy: ev.clientY, w0: r.width, h0: r.height };
    try { sel.setPointerCapture(ev.pointerId); } catch (e) { /* 忽略 */ }
  }

  document.addEventListener('pointermove', function (ev) {
    if (!drag || !sel) return;
    var key = selectorFor(sel);
    var s = state[key] = state[key] || {};
    if (drag.mode === 'resize') {
      s.w = Math.max(8, Math.round(drag.w0 + ev.clientX - drag.sx));
      s.h = Math.max(8, Math.round(drag.h0 + ev.clientY - drag.sy));
      sel.style.width = s.w + 'px';
      sel.style.height = s.h + 'px';
    } else {
      s.dx = Math.round(drag.dx0 + ev.clientX - drag.sx);
      s.dy = Math.round(drag.dy0 + ev.clientY - drag.sy);
      sel.style.transform = 'translate(' + s.dx + 'px,' + s.dy + 'px)';
    }
    positionHandle();
    updateHud();
  });

  document.addEventListener('pointerup', function () {
    if (drag) { persist(); drag = null; }
  });

  // ---------- 键盘：微调 / 上一级 ----------
  document.addEventListener('keydown', function (ev) {
    if (ev.target && (ev.target.tagName === 'TEXTAREA' || ev.target.tagName === 'INPUT')) return;
    if (ev.key === 'Escape' || ev.key === 'PageUp') { selectParent(); return; }
    if (!sel || drag) return;
    var step = ev.shiftKey ? 10 : 1;
    var map = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (!map[ev.key]) return;
    ev.preventDefault();
    var key = selectorFor(sel);
    var s = state[key] = state[key] || {};
    s.dx = (s.dx || 0) + map[ev.key][0];
    s.dy = (s.dy || 0) + map[ev.key][1];
    sel.style.transform = 'translate(' + s.dx + 'px,' + s.dy + 'px)';
    persist(); updateHud();
  });

  // ---------- 导出 ----------
  function openExport() {
    var existing = document.querySelector('.ed-modal');
    if (existing) existing.remove();
    var m = document.createElement('div');
    m.className = 'ed-modal';
    m.innerHTML = '<div class="ed-modal-card">' +
      '<h3>调整结果导出</h3>' +
      '<p>复制下面的 CSS 发给 Claude，即可写回正式代码。「下载 JSON 备份」可留档。</p>' +
      '<textarea readonly></textarea>' +
      '<div class="ed-modal-actions">' +
      '<button data-x="copy">复制 CSS</button>' +
      '<button data-x="json" class="ed-ghost">下载 JSON 备份</button>' +
      '<button data-x="close" class="ed-ghost">关闭</button>' +
      '</div></div>';
    m.querySelector('textarea').value = buildCss() || '/* 还没有任何调整 */';
    document.body.appendChild(m);
    m.addEventListener('click', function (ev) {
      var x = ev.target.getAttribute && ev.target.getAttribute('data-x');
      if (!x) { if (ev.target === m) m.remove(); return; }
      if (x === 'copy') {
        m.querySelector('textarea').select();
        if (navigator.clipboard) navigator.clipboard.writeText(m.querySelector('textarea').value);
        ev.target.textContent = '已复制 ✓';
      }
      if (x === 'json') {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
        a.download = 'editor-state.json';
        a.click();
      }
      if (x === 'close') m.remove();
    });
  }

  function buildCss() {
    var out = [];
    Object.keys(state).forEach(function (key) {
      var s = state[key];
      if (!s) return;
      var d = [];
      if (s.dx || s.dy) d.push('transform: translate(' + (s.dx || 0) + 'px, ' + (s.dy || 0) + 'px)');
      if (s.w) d.push('width: ' + s.w + 'px');
      if (s.h) d.push('height: ' + s.h + 'px');
      if (!d.length) return;
      out.push('/* ' + key + ' */\n' + key + ' {\n  ' + d.join(';\n  ') + ';\n}');
    });
    return out.join('\n\n');
  }
})();

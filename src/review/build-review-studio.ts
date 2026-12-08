import fs from 'node:fs';
import path from 'node:path';
import type { EpisodeBundle } from '../lib/episode-store.js';
import type { AuditReport } from '../schemas/audit.schema.js';

export interface ReviewStudioOptions {
  outHtmlPath?: string;
  comparePath?: string;
}

function safeReadJson(filePath: string): unknown | null {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function toRelWeb(fromDir: string, targetPath: string): string {
  return path.relative(fromDir, targetPath).split(path.sep).join('/');
}

export function buildReviewStudioHtml(bundle: EpisodeBundle, opts: ReviewStudioOptions = {}): { htmlPath: string; segmentCount: number } {
  const outHtmlPath = path.resolve(opts.outHtmlPath || path.join(bundle.dir, 'qa/review-studio/index.html'));
  const outDir = path.dirname(outHtmlPath);
  fs.mkdirSync(outDir, { recursive: true });

  const segmentsData = bundle.storyboard.segments.map((seg) => {
    const stateSeg = bundle.episode.segments.find((s) => s.id === seg.id);
    const renderAbs = stateSeg?.latestRenderPath ? path.resolve(bundle.dir, stateSeg.latestRenderPath) : null;
    const auditAbs = stateSeg?.latestAuditPath ? path.resolve(bundle.dir, stateSeg.latestAuditPath) : null;
    const audit = auditAbs && fs.existsSync(auditAbs) ? (safeReadJson(auditAbs) as AuditReport | null) : null;
    return {
      id: seg.id,
      title: seg.title,
      hook: seg.hook,
      visualDelta: seg.visualDelta,
      route: seg.route,
      durationSec: seg.durationSec,
      readingWindows: seg.readingWindows,
      allowedCuts: seg.allowedCuts,
      beats: seg.beats,
      status: stateSeg?.status ?? 'pending',
      renderVersion: stateSeg?.renderVersion ?? 0,
      videoUrl: renderAbs && fs.existsSync(renderAbs) ? toRelWeb(outDir, renderAbs) : null,
      audit,
    };
  });

  const masterRec = bundle.episode.artifacts['master'];
  const masterAbs = masterRec ? path.resolve(bundle.dir, masterRec.path) : null;
  const compareUrl = opts.comparePath && fs.existsSync(opts.comparePath) ? toRelWeb(outDir, path.resolve(opts.comparePath)) : null;

  const payload = {
    episodeId: bundle.episode.episodeId,
    title: bundle.episode.title,
    fps: bundle.episode.output.fps,
    width: bundle.episode.output.width,
    height: bundle.episode.output.height,
    theme: bundle.design.theme,
    masterVideoUrl: masterAbs && fs.existsSync(masterAbs) ? toRelWeb(outDir, masterAbs) : null,
    compareUrl,
    segments: segmentsData,
  };

  const jsonSafe = JSON.stringify(payload).replace(/</g, '\\u003c');

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${bundle.episode.title} · Interactive Review Studio</title>
  <style>
    :root { --bg:#0b1020; --panel:#121931; --elev:#1a2547; --border:#2b3c6b; --text:#f1f5ff; --muted:#93a4cc; --accent:#38bdf8; --ok:#34d399; --warn:#fbbf24; --bad:#f87171; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:"Segoe UI","Microsoft YaHei",sans-serif; background:var(--bg); color:var(--text); display:flex; flex-direction:column; min-height:100vh; }
    header { display:flex; align-items:center; justify-content:space-between; padding:12px 20px; background:var(--panel); border-bottom:1px solid var(--border); gap:12px; flex-wrap:wrap; }
    .title { font-weight:700; font-size:16px; display:flex; align-items:center; gap:10px; }
    .pill { font-size:12px; padding:3px 9px; border-radius:999px; background:var(--elev); border:1px solid var(--border); color:var(--accent); }
    .tabs { display:flex; gap:8px; flex-wrap:wrap; }
    .tab { padding:6px 12px; border-radius:8px; border:1px solid var(--border); background:var(--elev); color:var(--text); cursor:pointer; font-size:13px; }
    .tab.active { border-color:var(--accent); background:#18305b; }
    .main { display:grid; grid-template-columns:1.55fr 1fr; gap:16px; padding:16px 20px; flex:1; }
    @media (max-width:1100px){ .main{ grid-template-columns:1fr; } }
    .card { background:var(--panel); border:1px solid var(--border); border-radius:12px; padding:14px; display:flex; flex-direction:column; gap:12px; }
    .players { display:grid; grid-template-columns:1fr; gap:10px; }
    .players.ab { grid-template-columns:1fr 1fr; }
    video { width:100%; border-radius:8px; background:#000; max-height:420px; }
    .controls { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
    button { background:var(--elev); color:var(--text); border:1px solid var(--border); border-radius:7px; padding:6px 10px; cursor:pointer; font-size:12px; }
    button:hover { border-color:var(--accent); }
    button.primary { background:#0284c7; border-color:#38bdf8; font-weight:600; }
    .timecode { font-family:Consolas,monospace; font-size:13px; color:var(--accent); margin-left:auto; }
    #timelineSvg { width:100%; height:130px; background:#090e1c; border:1px solid var(--border); border-radius:8px; cursor:pointer; }
    .badges { display:flex; gap:8px; flex-wrap:wrap; }
    .badge { padding:4px 9px; border-radius:6px; font-size:12px; border:1px solid var(--border); cursor:pointer; }
    .badge.pass { border-color:var(--ok); color:var(--ok); }
    .badge.fail { border-color:var(--bad); color:var(--bad); background:rgba(248,113,113,.1); }
    .badge.warn { border-color:var(--warn); color:var(--warn); background:rgba(251,191,36,.08); }
    .beat { padding:9px 11px; border-radius:8px; border:1px solid var(--border); background:var(--elev); margin-bottom:8px; cursor:pointer; }
    .beat.active { border-color:var(--accent); box-shadow:0 0 0 1px var(--accent); }
    .beat-meta { font-size:12px; color:var(--accent); font-family:Consolas,monospace; }
    .muted { color:var(--muted); font-size:12px; }
    label { display:block; font-size:12px; color:var(--muted); margin:6px 0 3px; }
    input, textarea, select { width:100%; background:#0a0f1f; color:var(--text); border:1px solid var(--border); border-radius:7px; padding:7px 9px; font-size:13px; font-family:inherit; }
    textarea { min-height:68px; resize:vertical; }
    pre { background:#090e1c; border:1px solid var(--border); padding:10px; border-radius:8px; font-size:11px; overflow:auto; max-height:170px; margin:0; }
  </style>
</head>
<body>
  <header>
    <div class="title">
      <span>${bundle.episode.title}</span>
      <span class="pill">${bundle.episode.episodeId}</span>
      <span class="pill">${bundle.design.theme}</span>
    </div>
    <div class="tabs" id="segTabs"></div>
  </header>

  <div class="main">
    <div class="card">
      <div class="players" id="playerWrap">
        <div>
          <div class="muted" id="primaryLabel">Primary Render</div>
          <video id="videoA" controls preload="metadata"></video>
        </div>
        <div id="compareBox" style="display:none">
          <div class="muted">Compare Reference</div>
          <video id="videoB" controls muted preload="metadata"></video>
        </div>
      </div>

      <div class="controls">
        <button id="playBtn" class="primary">Play / Pause (Space)</button>
        <button data-step="-1">-1f</button>
        <button data-step="1">+1f</button>
        <button data-rate="0.5">0.5x</button>
        <button data-rate="1">1x</button>
        <button data-rate="1.5">1.5x</button>
        <button id="toggleCompareBtn">Toggle A/B</button>
        <span class="timecode" id="timeDisplay">0.000s / f0</span>
      </div>

      <svg id="timelineSvg" viewBox="0 0 1000 130" preserveAspectRatio="none"></svg>
      <div class="badges" id="gateBadges"></div>
      <div class="muted" id="auditSummary"></div>
    </div>

    <div class="card">
      <div>
        <strong>看点 (Hook)</strong>
        <div id="hookBox" class="muted" style="margin-top:4px;color:var(--text);"></div>
      </div>
      <div>
        <strong>分镜节拍与镜头 (Synced Beats)</strong>
        <div id="beatsBox" style="margin-top:8px;max-height:240px;overflow:auto;"></div>
      </div>
      <div style="border-top:1px solid var(--border);padding-top:10px;">
        <strong>一帧生成返修单 (Rework Ticket)</strong>
        <label>用户原话 / 问题现象 (User Quote)</label>
        <textarea id="rwQuote" placeholder="例如：这里节奏突然停了一下，曲线推进不够干脆"></textarea>
        <label>违反规则 / 门禁 (Rule / Gate)</label>
        <select id="rwRule">
          <option value="stillness.compositionHold">构图停滞超过 2 秒</option>
          <option value="d1.noPureOpacityFade">D1 违规：纯透明度淡入淡出</option>
          <option value="flicker.alternatingFrame">隔帧闪烁 (Flicker)</option>
          <option value="localPop.oneFrame">局部一帧突现 (Local Pop)</option>
          <option value="camera.smoothstep">运镜曲线发平 (Smoothstep)</option>
          <option value="custom">其他观感/节奏问题</option>
        </select>
        <label>不动什么 (Keep Items, 逗号分隔)</label>
        <input id="rwKeep" placeholder="背景配色, 标题字体, 配音时间轴" />
        <label>可执行修改动作 (Actionable Fix)</label>
        <input id="rwFix" placeholder="将入场改为 clip-path 展开，并提前 0.15s 触发下游响应" />
        <div class="controls" style="margin-top:10px;">
          <button id="genTicketBtn" class="primary">生成 Rework Ticket JSON</button>
          <button id="copyTicketBtn">复制 JSON</button>
          <button id="dlTicketBtn">下载 rework-ticket.json</button>
        </div>
        <pre id="ticketPreview" style="margin-top:8px;">点击“生成”将自动绑定当前秒点与激活节拍。</pre>
      </div>
    </div>
  </div>

  <script>
    const DATA = ${jsonSafe};
    let activeIdx = 0;
    const videoA = document.getElementById('videoA');
    const videoB = document.getElementById('videoB');
    const tabsEl = document.getElementById('segTabs');
    const timelineSvg = document.getElementById('timelineSvg');
    const beatsBox = document.getElementById('beatsBox');
    const hookBox = document.getElementById('hookBox');
    const gateBadges = document.getElementById('gateBadges');
    const auditSummary = document.getElementById('auditSummary');
    const timeDisplay = document.getElementById('timeDisplay');

    function renderTabs() {
      tabsEl.innerHTML = '';
      DATA.segments.forEach((s, i) => {
        const b = document.createElement('button');
        b.className = 'tab' + (i === activeIdx ? ' active' : '');
        const tag = s.audit ? (s.audit.overallStatus === 'pass' ? '✓' : '✗') : '•';
        b.textContent = tag + ' ' + s.id + ' ' + s.title;
        b.onclick = () => selectSegment(i);
        tabsEl.appendChild(b);
      });
    }

    function seekTo(sec) {
      videoA.currentTime = Math.max(0, sec);
      if (videoB.src) videoB.currentTime = Math.max(0, sec);
      updatePlayhead();
    }

    function drawTimeline(seg) {
      const dur = Math.max(seg.durationSec || 1, seg.audit?.stillness?.duration || 1);
      const x = (t) => (t / dur) * 1000;
      let svg = '';
      for (const rw of (seg.readingWindows || [])) {
        svg += '<rect x="' + x(rw.t0) + '" y="4" width="' + Math.max(2, x(rw.t1) - x(rw.t0)) + '" height="96" fill="rgba(52,211,153,0.14)"/>';
      }
      const area = seg.audit?.stillness?.area || [];
      const fps = seg.audit?.stillness?.measured?.method?.match(/(\\d+)fps/)?.[1] ? Number(RegExp.$1) : 30;
      const bw = Math.max(1.5, 1000 / Math.max(1, area.length));
      for (let i = 1; i < area.length; i++) {
        const val = Math.min(area[i], 15) / 15;
        const h = Math.max(2, val * 86);
        const t = (i - 1) / fps;
        svg += '<rect x="' + x(t) + '" y="' + (100 - h) + '" width="' + bw + '" height="' + h + '" fill="#38bdf8"/>';
      }
      for (const hold of (seg.audit?.stillness?.measured?.composition?.holds || [])) {
        svg += '<rect x="' + x(hold.start) + '" y="104" width="' + Math.max(3, x(hold.end) - x(hold.start)) + '" height="6" fill="#a855f7"/>';
      }
      for (const ev of (seg.audit?.flicker?.events || [])) {
        svg += '<rect x="' + x(ev.startSec) + '" y="4" width="6" height="96" fill="#f87171"/>';
      }
      for (const pop of (seg.audit?.localPop?.events || [])) {
        svg += '<circle cx="' + x(pop.timeSec) + '" cy="14" r="5" fill="#fbbf24"/>';
      }
      for (const b of seg.beats) {
        svg += '<line x1="' + x(b.at) + '" y1="0" x2="' + x(b.at) + '" y2="112" stroke="rgba(255,255,255,0.22)" stroke-dasharray="3 3"/>';
      }
      svg += '<line id="playheadLine" x1="0" y1="0" x2="0" y2="130" stroke="#facc15" stroke-width="2"/>';
      timelineSvg.innerHTML = svg;
    }

    function updatePlayhead() {
      const seg = DATA.segments[activeIdx];
      const dur = Math.max(seg.durationSec || 1, videoA.duration || 1);
      const t = videoA.currentTime || 0;
      const frame = Math.round(t * DATA.fps);
      timeDisplay.textContent = t.toFixed(3) + 's / f' + frame;
      const line = document.getElementById('playheadLine');
      if (line) {
        const px = Math.min(1000, Math.max(0, (t / dur) * 1000));
        line.setAttribute('x1', String(px));
        line.setAttribute('x2', String(px));
      }
      document.querySelectorAll('.beat').forEach((el) => {
        const s = Number(el.dataset.start), e = Number(el.dataset.end);
        el.classList.toggle('active', t >= s && t <= e);
      });
    }

    function selectSegment(i) {
      activeIdx = i;
      renderTabs();
      const seg = DATA.segments[i];
      videoA.src = seg.videoUrl || DATA.masterVideoUrl || '';
      if (DATA.compareUrl) videoB.src = DATA.compareUrl;
      hookBox.textContent = seg.hook + '（增量：' + seg.visualDelta + '）';
      beatsBox.innerHTML = '';
      seg.beats.forEach((b) => {
        const div = document.createElement('div');
        div.className = 'beat';
        div.dataset.start = String(b.at);
        div.dataset.end = String(b.at + b.dur);
        div.innerHTML = '<div class="beat-meta">' + b.id + ' · ' + b.at.toFixed(2) + 's–' + (b.at + b.dur).toFixed(2) + 's · ' + b.cameraMove + '</div><div>' + b.visualEvent + '</div><div class="muted">' + b.framingChange + '</div>';
        div.onclick = () => seekTo(b.at);
        beatsBox.appendChild(div);
      });

      gateBadges.innerHTML = '';
      if (seg.audit) {
        const addBadge = (text, cls, t) => {
          const span = document.createElement('span');
          span.className = 'badge ' + cls;
          span.textContent = text;
          if (t !== undefined) span.onclick = () => seekTo(t);
          gateBadges.appendChild(span);
        };
        addBadge('Overall: ' + seg.audit.overallStatus.toUpperCase(), seg.audit.overallStatus === 'pass' ? 'pass' : 'fail');
        const st = seg.audit.stillness;
        if (st) addBadge('Stillness: ' + st.status + ' (' + Math.round((st.measured?.ratio || 0) * 100) + '%)', st.status === '通过' ? 'pass' : 'fail');
        const fl = seg.audit.flicker;
        if (fl) addBadge('Flicker: ' + fl.events.length + ' hits', fl.status === 'pass' ? 'pass' : 'fail', fl.events[0]?.startSec);
        const lp = seg.audit.localPop;
        if (lp) addBadge('LocalPop: ' + lp.events.length + ' warns', lp.events.length === 0 ? 'pass' : 'warn', lp.events[0]?.timeSec);
        auditSummary.textContent = (seg.audit.hardFailures || []).concat(seg.audit.warnings || []).join(' | ') || 'All automated motion gates passed.';
      } else {
        auditSummary.textContent = 'No audit-report.json linked yet.';
      }
      drawTimeline(seg);
      updatePlayhead();
    }

    timelineSvg.addEventListener('click', (e) => {
      const rect = timelineSvg.getBoundingClientRect();
      const seg = DATA.segments[activeIdx];
      const dur = Math.max(seg.durationSec || 1, videoA.duration || 1);
      seekTo(((e.clientX - rect.left) / rect.width) * dur);
    });

    videoA.addEventListener('timeupdate', updatePlayhead);
    document.getElementById('playBtn').onclick = () => {
      if (videoA.paused) { videoA.play(); if (videoB.src) videoB.play(); }
      else { videoA.pause(); if (videoB.src) videoB.pause(); }
    };
    document.querySelectorAll('[data-step]').forEach((btn) => {
      btn.onclick = () => { videoA.pause(); seekTo(videoA.currentTime + Number(btn.dataset.step) / DATA.fps); };
    });
    document.querySelectorAll('[data-rate]').forEach((btn) => {
      btn.onclick = () => { videoA.playbackRate = Number(btn.dataset.rate); if (videoB.src) videoB.playbackRate = videoA.playbackRate; };
    });
    document.getElementById('toggleCompareBtn').onclick = () => {
      const box = document.getElementById('compareBox');
      const wrap = document.getElementById('playerWrap');
      const show = box.style.display === 'none';
      box.style.display = show ? 'block' : 'none';
      wrap.classList.toggle('ab', show);
    };
    document.addEventListener('keydown', (e) => {
      if (e.target && ['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)) return;
      if (e.code === 'Space') { e.preventDefault(); document.getElementById('playBtn').click(); }
    });

    let lastTicketJson = '';
    document.getElementById('genTicketBtn').onclick = () => {
      const seg = DATA.segments[activeIdx];
      const t = Math.round((videoA.currentTime || 0) * 1000) / 1000;
      const ticket = {
        schemaVersion: 1,
        ticketId: 'rw-' + seg.id + '-' + Date.now(),
        episodeId: DATA.episodeId,
        segmentId: seg.id,
        createdAt: new Date().toISOString(),
        sourceRenderPath: seg.videoUrl || undefined,
        items: [{
          id: 'item-1',
          timestampSec: t,
          rangeSec: [Math.max(0, Math.round((t - 0.5) * 100) / 100), Math.round((t + 1.0) * 100) / 100],
          userQuote: document.getElementById('rwQuote').value || '需要调整此处动态节奏',
          violatedRuleOrGate: document.getElementById('rwRule').value,
          keepItems: document.getElementById('rwKeep').value.split(/[,，]/).map((s) => s.trim()).filter(Boolean),
          actionableFix: document.getElementById('rwFix').value || '调整该时间窗动作曲线与前后接棒',
          patchOnlyIfTimingUnchanged: true,
        }],
      };
      lastTicketJson = JSON.stringify(ticket, null, 2);
      document.getElementById('ticketPreview').textContent = lastTicketJson;
    };
    document.getElementById('copyTicketBtn').onclick = () => { if (lastTicketJson) navigator.clipboard?.writeText(lastTicketJson); };
    document.getElementById('dlTicketBtn').onclick = () => {
      if (!lastTicketJson) document.getElementById('genTicketBtn').click();
      const blob = new Blob([lastTicketJson], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'rework-ticket.json';
      a.click();
    };

    selectSegment(0);
  </script>
</body>
</html>`;

  fs.writeFileSync(outHtmlPath, html, 'utf8');
  return { htmlPath: outHtmlPath, segmentCount: segmentsData.length };
}

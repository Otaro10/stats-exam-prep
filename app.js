/* =========================================================
   統計與生活 考前互動複習實驗室 — Interactive Engine
   Pure Vanilla JS · Works on file:// & HTTP · Zero fetch()
   Strictly excludes CH07.4 (樣本大小的決定)
   ========================================================= */
(function () {
  "use strict";

  const STORAGE_KEY = "stats_exam_lab_v1";
  const DEFAULT_STATE = {
    labsVisited: [],
    trapsChecked: [],
    fcKnown: [],
    quizBestScore: null
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_STATE };
      const parsed = JSON.parse(raw);
      return {
        labsVisited: Array.isArray(parsed.labsVisited) ? parsed.labsVisited : [],
        trapsChecked: Array.isArray(parsed.trapsChecked) ? parsed.trapsChecked : [],
        fcKnown: Array.isArray(parsed.fcKnown) ? parsed.fcKnown : [],
        quizBestScore: typeof parsed.quizBestScore === "number" ? parsed.quizBestScore : null
      };
    } catch (_) {
      return { ...DEFAULT_STATE };
    }
  }

  let appState = loadState();
  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
    } catch (_) { /* ignore storage errors in restricted contexts */ }
    updateProgressBar();
  }

  function markLabVisited(labId) {
    if (!appState.labsVisited.includes(labId)) {
      appState.labsVisited.push(labId);
      saveState();
    }
  }

  /* ---------------------------------------------------------
     Progress Bar & Reset
     --------------------------------------------------------- */
  const LAB_IDS = ["lab-1a", "lab-1b", "lab-2a", "lab-2b", "lab-3a", "lab-4a", "lab-4b", "lab-4c"];

  function updateProgressBar() {
    const labScore = Math.min(appState.labsVisited.length, LAB_IDS.length) / LAB_IDS.length * 40;
    const trapScore = Math.min(appState.trapsChecked.length, 10) / 10 * 25;
    const fcScore = Math.min(appState.fcKnown.length, 14) / 14 * 15;
    const quizScore = appState.quizBestScore !== null ? (appState.quizBestScore / 12) * 20 : 0;
    const total = Math.round(Math.min(100, labScore + trapScore + fcScore + quizScore));

    const fill = document.getElementById("progress-fill");
    const pct = document.getElementById("progress-pct");
    const detail = document.getElementById("progress-detail");
    if (fill) fill.style.width = total + "%";
    if (pct) pct.textContent = total + "%";
    if (detail) {
      const best = appState.quizBestScore !== null ? `最高 ${appState.quizBestScore}/12` : "尚未測驗";
      detail.textContent = `實驗 ${appState.labsVisited.length}/${LAB_IDS.length} · 陷阱 ${appState.trapsChecked.length}/10 · ${best}`;
    }
  }

  /* ---------------------------------------------------------
     HiDPI Canvas Helper
     --------------------------------------------------------- */
  function setupCanvas(canvas) {
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(120, Math.round(rect.width));
    const height = Math.max(100, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: width, h: height };
  }

  function gaussian(x, mean, sd) {
    const z = (x - mean) / sd;
    return Math.exp(-0.5 * z * z) / (sd * Math.sqrt(2 * Math.PI));
  }

  function randNormal(mean, sd) {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return mean + sd * Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  }

  /* ---------------------------------------------------------
     Scrollspy Navigation
     --------------------------------------------------------- */
  function initScrollspy() {
    const topNav = document.getElementById("top-nav");
    const navLinks = Array.from(document.querySelectorAll(".nav-link[data-section]"));
    const sections = navLinks.map((a) => document.getElementById(a.dataset.section)).filter(Boolean);
    if (!("IntersectionObserver" in window) || sections.length === 0) return;

    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          navLinks.forEach((l) => {
            const isActive = l.dataset.section === entry.target.id;
            l.classList.toggle("active", isActive);
            if (isActive && topNav && topNav.scrollWidth > topNav.clientWidth + 4) {
              const targetLeft = l.offsetLeft - (topNav.clientWidth - l.offsetWidth) / 2;
              topNav.scrollTo({ left: Math.max(0, targetLeft), behavior: "smooth" });
            }
          });
        }
      });
    }, { rootMargin: "-25% 0px -65% 0px", threshold: 0.01 });

    sections.forEach((sec) => io.observe(sec));
  }

  /* ---------------------------------------------------------
     HERO: Normal Distribution 68-95-99.7 Explorer
     --------------------------------------------------------- */
  let heroSigma = 2;
  const SIGMA_INFO = {
    1: { pct: "約 68%", formula: "區間：μ ± 1σ（兩側各剩約 15.9%，反曲點所在位置）" },
    2: { pct: "約 95%", formula: "區間：μ ± 2σ（兩側各剩約 2.5%，對應 95% 信賴水準概念）" },
    3: { pct: "約 99.7%", formula: "區間：μ ± 3σ（兩側各剩約 0.15%，幾乎涵蓋全部資料）" }
  };

  function drawHeroBell() {
    const canvas = document.getElementById("hero-bell-canvas");
    const setup = setupCanvas(canvas);
    if (!setup) return;
    const { ctx, w, h } = setup;
    ctx.clearRect(0, 0, w, h);

    const padL = 22, padR = 22, padT = 22, padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const xMin = -3.8, xMax = 3.8;
    const maxY = gaussian(0, 0, 1);

    const toX = (x) => padL + ((x - xMin) / (xMax - xMin)) * plotW;
    const toY = (y) => padT + plotH - (y / (maxY * 1.12)) * plotH;

    // Subtle grid lines
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    for (let s = -3; s <= 3; s++) {
      const gx = toX(s);
      ctx.beginPath();
      ctx.moveTo(gx, padT);
      ctx.lineTo(gx, padT + plotH);
      ctx.stroke();
    }

    // Shaded area for selected sigma
    ctx.beginPath();
    const steps = 160;
    const startX = -heroSigma;
    const endX = heroSigma;
    ctx.moveTo(toX(startX), toY(0));
    for (let i = 0; i <= steps; i++) {
      const xv = startX + (endX - startX) * (i / steps);
      ctx.lineTo(toX(xv), toY(gaussian(xv, 0, 1)));
    }
    ctx.lineTo(toX(endX), toY(0));
    ctx.closePath();
    ctx.fillStyle = "rgba(56, 189, 248, 0.28)";
    ctx.fill();

    // Inner ±1σ brighter hint when >=2
    if (heroSigma >= 2) {
      ctx.beginPath();
      ctx.moveTo(toX(-1), toY(0));
      for (let i = 0; i <= 80; i++) {
        const xv = -1 + 2 * (i / 80);
        ctx.lineTo(toX(xv), toY(gaussian(xv, 0, 1)));
      }
      ctx.lineTo(toX(1), toY(0));
      ctx.closePath();
      ctx.fillStyle = "rgba(56, 189, 248, 0.22)";
      ctx.fill();
    }

    // Full bell curve stroke
    ctx.beginPath();
    for (let i = 0; i <= 200; i++) {
      const xv = xMin + (xMax - xMin) * (i / 200);
      const px = toX(xv);
      const py = toY(gaussian(xv, 0, 1));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = "#F8FAFC";
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Inflection point dots at ±1σ
    [-1, 1].forEach((s) => {
      ctx.beginPath();
      ctx.arc(toX(s), toY(gaussian(s, 0, 1)), 4, 0, Math.PI * 2);
      ctx.fillStyle = heroSigma === 1 ? "#F59E0B" : "#38BDF8";
      ctx.fill();
    });

    // Mean center line
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "#F59E0B";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(toX(0), toY(0));
    ctx.lineTo(toX(0), toY(maxY));
    ctx.stroke();
    ctx.restore();

    // Baseline
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(padL, toY(0));
    ctx.lineTo(padL + plotW, toY(0));
    ctx.stroke();

    // Labels
    ctx.fillStyle = "#CBD5E1";
    ctx.font = "600 11.5px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    const labels = [
      [-3, "-3σ"], [-2, "-2σ"], [-1, "-1σ"], [0, "μ"], [1, "+1σ"], [2, "+2σ"], [3, "+3σ"]
    ];
    labels.forEach(([val, txt]) => {
      ctx.fillStyle = Math.abs(val) === heroSigma || val === 0 ? "#F59E0B" : "#CBD5E1";
      ctx.fillText(txt, toX(val), padT + plotH + 19);
    });

    // Top annotation
    ctx.fillStyle = "#38BDF8";
    ctx.font = "700 13px 'Noto Sans TC', sans-serif";
    ctx.fillText(SIGMA_INFO[heroSigma].pct, toX(0), toY(gaussian(0, 0, 1) * 0.42));
  }

  function initHeroBell() {
    const btns = document.querySelectorAll(".sigma-btn");
    btns.forEach((btn) => {
      btn.addEventListener("click", () => {
        heroSigma = Number(btn.dataset.sigma);
        btns.forEach((b) => b.classList.toggle("active", b === btn));
        document.getElementById("hero-bell-readout").textContent = SIGMA_INFO[heroSigma].pct;
        document.getElementById("hero-bell-formula").textContent = SIGMA_INFO[heroSigma].formula;
        drawHeroBell();
      });
    });
    drawHeroBell();
  }

  /* ---------------------------------------------------------
     LAB 1A: 4 Sampling Methods Visualizer (48 units)
     --------------------------------------------------------- */
  let samplingMode = "srs";
  let systematicTrap = false;
  let lastSelected = [];

  // 48 units arranged in 6 clusters (rows = 6 clusters of 8? Or 4 horizontal strata of 12 / 6 clusters of 8)
  // Using 4 strata (colored groups of 12) in 6 rows x 8 cols:
  // Actually let's make 6 rows x 8 cols:
  // In stratified mode, 4 color strata of 12 each (top-left, top-right, bottom-left, bottom-right? No, rows/bands are super clear: 4 rows of 12? 48 = 6 cols? Use 8 cols x 6 rows).
  // Let's map:
  //   Strata (color): 4 strata of 12 each (index 0..11 = 0, 12..23 = 1, 24..35 = 2, 36..47 = 3).
  //   Wait: 12 items = 1.5 rows on 8-col grid -> slightly awkward.
  //   Even cleaner: 4 strata = 2 cols each (cols 0-1 blue, 2-3 green, 4-5 yellow, 6-7 red) -> 12 per stratum!
  //   Clusters (6 clusters) = each row of 8 is one cluster (e.g. 6 classes of 8 students each)!
  //   If systematic trap is ON, each row (class) is sorted short->tall (145cm..180cm), and k=8 picks the EXACT same column (e.g. 2nd shortest in every class)!
  //   When systematic trap is OFF, we use k=6 with random start 0..5 across 48 items.

  function getUnitStratum(idx) {
    const col = idx % 8;
    return Math.floor(col / 2); // 0, 1, 2, 3 (each has 12 units)
  }

  function getUnitCluster(idx) {
    return Math.floor(idx / 8); // 0..5 (6 rows = 6 classes of 8)
  }

  function getUnitHeight(idx) {
    const col = idx % 8;
    if (systematicTrap) {
      return 142 + col * 5; // 142, 147, 152, 157, 162, 167, 172, 177 (strictly sorted in each row!)
    }
    // deterministic pseudo-random unsorted heights around mean 159.5
    const heights = [
      167, 147, 177, 152, 162, 142, 172, 157,
      152, 172, 142, 167, 157, 177, 147, 162,
      177, 157, 162, 147, 172, 152, 142, 167,
      147, 167, 152, 177, 142, 162, 157, 172,
      162, 142, 172, 157, 177, 147, 167, 152,
      157, 177, 147, 162, 152, 172, 142, 167
    ];
    return heights[idx];
  }

  function computeSample() {
    const selected = [];
    if (samplingMode === "srs") {
      const pool = Array.from({ length: 48 }, (_, i) => i);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      selected.push(...pool.slice(0, 8).sort((a, b) => a - b));
    } else if (samplingMode === "systematic") {
      if (systematicTrap) {
        const start = Math.floor(Math.random() * 8); // pick exact same position in every row!
        for (let i = start; i < 48; i += 8) selected.push(i);
      } else {
        const start = Math.floor(Math.random() * 6);
        for (let i = start; i < 48; i += 6) selected.push(i);
      }
    } else if (samplingMode === "stratified") {
      for (let s = 0; s < 4; s++) {
        const stratum = [];
        for (let i = 0; i < 48; i++) {
          if (getUnitStratum(i) === s) stratum.push(i);
        }
        for (let i = stratum.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [stratum[i], stratum[j]] = [stratum[j], stratum[i]];
        }
        selected.push(...stratum.slice(0, 2));
      }
      selected.sort((a, b) => a - b);
    } else if (samplingMode === "cluster") {
      const clusters = [0, 1, 2, 3, 4, 5];
      for (let i = clusters.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [clusters[i], clusters[j]] = [clusters[j], clusters[i]];
      }
      const chosen = clusters.slice(0, 2);
      for (let i = 0; i < 48; i++) {
        if (chosen.includes(getUnitCluster(i))) selected.push(i);
      }
    }
    return selected;
  }

  function renderSamplingLab() {
    const grid = document.getElementById("sampling-grid");
    if (!grid) return;
    lastSelected = computeSample();
    const selSet = new Set(lastSelected);

    grid.innerHTML = "";
    for (let i = 0; i < 48; i++) {
      const div = document.createElement("div");
      const stratum = getUnitStratum(i);
      div.className = `pop-unit stratum-${stratum}` +
        (samplingMode === "cluster" ? " cluster-box" : "") +
        (selSet.has(i) ? " selected" : "");
      const hVal = getUnitHeight(i);
      div.innerHTML = `<span>${i + 1}</span>` +
        (samplingMode === "systematic" && systematicTrap ? `<span class="unit-h">${hVal}</span>` : "");
      div.title = `編號 ${i + 1} · 身高 ${hVal}cm · 第 ${getUnitCluster(i) + 1} 班`;
      grid.appendChild(div);
    }

    const avgH = lastSelected.reduce((acc, idx) => acc + getUnitHeight(idx), 0) / lastSelected.length;
    const trueMean = 159.5;
    const strataCounts = [0, 0, 0, 0];
    lastSelected.forEach((idx) => { strataCounts[getUnitStratum(idx)]++; });

    const titleEl = document.getElementById("sampling-readout-title");
    const statsEl = document.getElementById("sampling-readout-stats");
    const noteEl = document.getElementById("sampling-readout-note");

    if (samplingMode === "srs") {
      titleEl.textContent = "簡單隨機抽樣（SRS）";
      statsEl.innerHTML = `隨機抽出 <span class="cyan">${lastSelected.length}</span> 人 · 各色層人數 <span class="cyan">${strataCounts.join(" / ")}</span>`;
      noteEl.textContent = "每位個體中選機率完全相等（8/48）。注意每次抽樣各色層人數不一定剛好 2/2/2/2。";
    } else if (samplingMode === "systematic") {
      if (systematicTrap) {
        const diff = (avgH - trueMean).toFixed(1);
        titleEl.textContent = "系統抽樣（啟用週期排列陷阱！k=8）";
        statsEl.innerHTML = `樣本平均身高 <span class="cyan">${avgH.toFixed(1)} cm</span>（母體真實平均 ${trueMean} cm，偏差 <strong>${diff > 0 ? "+" : ""}${diff} cm</strong>）`;
        noteEl.textContent = "每列（每班）已依身高由矮到高排序，等距 k=8 剛好每班都抽到同一個身高順位，產生嚴重系統偏差！";
      } else {
        titleEl.textContent = "系統抽樣（等距 k=6）";
        statsEl.innerHTML = `抽出 <span class="cyan">${lastSelected.length}</span> 人 · 樣本平均身高 <span class="cyan">${avgH.toFixed(1)} cm</span>（真實 ${trueMean} cm）`;
        noteEl.textContent = "先隨機決定起點，再每隔 6 位抽 1 位，執行簡單。試試勾選上方「週期排列陷阱」看看會發生什麼事！";
      }
    } else if (samplingMode === "stratified") {
      titleEl.textContent = "分層隨機抽樣（Stratified）";
      statsEl.innerHTML = `共抽出 <span class="cyan">${lastSelected.length}</span> 人 · 藍／綠／黃／紅層各 <span class="cyan">${strataCounts.join(" / ")}</span> 人`;
      noteEl.textContent = "四種顏色代表四個「層」，每層各隨機抽 2 人，保證每一層都有代表，大幅降低抽樣誤差！";
    } else {
      const pickedRows = [...new Set(lastSelected.map((i) => getUnitCluster(i) + 1))].join("、");
      titleEl.textContent = "集體抽樣（Cluster Sampling）";
      statsEl.innerHTML = `隨機抽中第 <span class="cyan">${pickedRows}</span> 橫列（2 班全查），共 <span class="cyan">${lastSelected.length}</span> 人`;
      noteEl.textContent = "把每一橫列當作一個班級（集體），隨機選 2 個班全班普查。省時省錢，但若班級間有差異會產生較大偏差。";
    }
  }

  function initSamplingLab() {
    const modeBtns = document.querySelectorAll(".sampling-mode-btn");
    const trapWrap = document.getElementById("systematic-trap-wrap");
    const trapToggle = document.getElementById("systematic-trap-toggle");
    const resampleBtn = document.getElementById("btn-resample");

    modeBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        samplingMode = btn.dataset.mode;
        modeBtns.forEach((b) => b.classList.toggle("active", b === btn));
        trapWrap.style.display = samplingMode === "systematic" ? "inline-flex" : "none";
        markLabVisited("lab-1a");
        renderSamplingLab();
      });
    });
    trapToggle.addEventListener("change", () => {
      systematicTrap = trapToggle.checked;
      markLabVisited("lab-1a");
      renderSamplingLab();
    });
    resampleBtn.addEventListener("click", () => {
      markLabVisited("lab-1a");
      renderSamplingLab();
    });
    renderSamplingLab();
  }

  /* ---------------------------------------------------------
     LAB 1B: Bias x Variability Targets + 1/sqrt(n) Slider
     --------------------------------------------------------- */
  const TARGET_CONFIGS = [
    { id: "target-canvas-0", bx: 0.34, by: -0.32, sd: 0.06 }, // High bias, low var
    { id: "target-canvas-1", bx: 0.0, by: 0.0, sd: 0.25 },   // Low bias, high var
    { id: "target-canvas-2", bx: 0.32, by: -0.28, sd: 0.24 },// High bias, high var
    { id: "target-canvas-3", bx: 0.0, by: 0.0, sd: 0.065 }   // Low bias, low var
  ];

  function drawTargets() {
    TARGET_CONFIGS.forEach((cfg) => {
      const canvas = document.getElementById(cfg.id);
      const setup = setupCanvas(canvas);
      if (!setup) return;
      const { ctx, w, h } = setup;
      const cx = w / 2, cy = h / 2;
      const maxR = Math.min(w, h) * 0.44;
      ctx.clearRect(0, 0, w, h);

      // Rings
      const rings = [
        [1.0, "#BFDBFE"],
        [0.75, "#FFFFFF"],
        [0.5, "#BFDBFE"],
        [0.25, "#F59E0B"]
      ];
      rings.forEach(([ratio, color]) => {
        ctx.beginPath();
        ctx.arc(cx, cy, maxR * ratio, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = "#1E3A5F";
        ctx.lineWidth = 1;
        ctx.stroke();
      });

      // 12 arrow dots
      for (let i = 0; i < 12; i++) {
        const dx = randNormal(cfg.bx, cfg.sd) * maxR * 1.15;
        const dy = randNormal(cfg.by, cfg.sd) * maxR * 1.15;
        const px = Math.max(8, Math.min(w - 8, cx + dx));
        const py = Math.max(8, Math.min(h - 8, cy + dy));
        ctx.beginPath();
        ctx.arc(px, py, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = "#0E2238";
        ctx.fill();
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    });
  }

  function updateMoe(n) {
    const nNum = Math.max(50, Math.min(2527, Number(n)));
    const moePct = (1 / Math.sqrt(nNum)) * 100;
    document.getElementById("moe-n-val").textContent = nNum.toLocaleString("en-US");
    document.getElementById("moe-pct-val").textContent = `±${moePct.toFixed(2)}%`;

    // Axis spans -15% to +15% (total 30%)
    const halfWidthPct = Math.min(50, (moePct / 15) * 50);
    const fill = document.getElementById("moe-band-fill");
    fill.style.left = (50 - halfWidthPct) + "%";
    fill.style.width = (halfWidthPct * 2) + "%";

    const exLow = Math.max(0, 50 - moePct).toFixed(1);
    const exHigh = Math.min(100, 50 + moePct).toFixed(1);
    document.getElementById("moe-band-text").innerHTML =
      `套用速算公式：<code>1 / √${nNum} = ${(1 / Math.sqrt(nNum)).toFixed(4)}</code> → 95% 誤差界限約 <strong>±${moePct.toFixed(2)}%</strong>。` +
      ` 若母體真實比例為 50%，約 95% 的隨機樣本結果會落在 <strong>${exLow}% ～ ${exHigh}%</strong> 之間。`;

    document.querySelectorAll(".moe-preset").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.n) === nNum);
      b.classList.toggle("btn-u1", Number(b.dataset.n) === nNum);
    });
  }

  function initLab1B() {
    document.getElementById("btn-reshoot-targets").addEventListener("click", () => {
      markLabVisited("lab-1b");
      drawTargets();
    });
    const slider = document.getElementById("moe-slider");
    slider.addEventListener("input", () => {
      markLabVisited("lab-1b");
      updateMoe(slider.value);
    });
    document.querySelectorAll(".moe-preset").forEach((btn) => {
      btn.addEventListener("click", () => {
        slider.value = btn.dataset.n;
        markLabVisited("lab-1b");
        updateMoe(btn.dataset.n);
      });
    });
    drawTargets();
    updateMoe(1068);
  }

  /* ---------------------------------------------------------
     LAB 2A: Simpson's Paradox & Lurking Variables
     --------------------------------------------------------- */
  let simpsonCase = "admission";
  let simpsonView = "combined";

  const SIMPSON_DATA = {
    admission: {
      combined: [
        {
          title: "全校合計（合併總表）",
          meta: "隱藏變數「申請學院」被混在一起看",
          rows: [
            { label: "男性申請者", val: 55, text: "55% (198/360)", cls: "win" },
            { label: "女性申請者", val: 44, text: "44% (88/200)", cls: "b" }
          ]
        }
      ],
      split: [
        {
          title: "商學院（難考，整體通過率低）",
          meta: "200 位女生中有 120 位 (60%) 申請這間難考學院",
          rows: [
            { label: "男性申請者", val: 15, text: "15% (18/120)", cls: "a" },
            { label: "女性申請者", val: 20, text: "20% (24/120)", cls: "win" }
          ]
        },
        {
          title: "藝術學院（好考，整體通過率高）",
          meta: "360 位男生中有 240 位 (67%) 申請這間好考學院",
          rows: [
            { label: "男性申請者", val: 75, text: "75% (180/240)", cls: "a" },
            { label: "女性申請者", val: 80, text: "80% (64/80)", cls: "win" }
          ]
        }
      ],
      combinedNote: "單看總表，男生通過率（55%）高於女生（44%），看起來像是學校歧視女生！點擊右上方「<strong>拆開隱藏變數</strong>」看看真相。",
      splitNote: "<strong>辛普森悖論大翻轉！</strong>拆開後，無論商學院（女 20% &gt; 男 15%）還是藝術學院（女 80% &gt; 男 75%），其實<strong>都是女生通過率較高</strong>！「申請科目」就是隱藏變數。"
    },
    editorial: {
      combined: [
        {
          title: "兩市總表（不分教育程度）",
          meta: "各抽 100 位市民調查是否讀報紙社論",
          rows: [
            { label: "A 市市民", val: 50, text: "50% (50/100)", cls: "win" },
            { label: "B 市市民", val: 35, text: "35% (35/100)", cls: "b" }
          ]
        }
      ],
      split: [
        {
          title: "教育程度：高",
          meta: "A 市有 40 人，B 市只有 20 人",
          rows: [
            { label: "A 市市民", val: 75, text: "75% (30/40)", cls: "a" },
            { label: "B 市市民", val: 75, text: "75% (15/20)", cls: "a" }
          ]
        },
        {
          title: "教育程度：中",
          meta: "A 市 40 人，B 市 40 人",
          rows: [
            { label: "A 市市民", val: 50, text: "50% (20/40)", cls: "a" },
            { label: "B 市市民", val: 50, text: "50% (20/40)", cls: "a" }
          ]
        },
        {
          title: "教育程度：低",
          meta: "A 市只有 20 人，B 市有 40 人",
          rows: [
            { label: "A 市市民", val: 0, text: "0% (0/20)", cls: "a" },
            { label: "B 市市民", val: 0, text: "0% (0/40)", cls: "a" }
          ]
        }
      ],
      combinedNote: "單看總表，A 市讀社論比例（50%）遠高於 B 市（35%）。住在 A 市真的比較愛讀社論嗎？點擊「<strong>拆開隱藏變數</strong>」檢查！",
      splitNote: "<strong>嫌疑犯現身：教育程度！</strong>在同一個教育程度裡，A、B 兩市讀社論的比例<strong>一模一樣</strong>（75%、50%、0%）。A 市總比例較高，純粹是因為高教育程度人口較多（40 人 vs 20 人）。"
    }
  };

  function renderSimpson() {
    const stage = document.getElementById("simpson-stage");
    const expl = document.getElementById("simpson-explanation");
    const data = SIMPSON_DATA[simpsonCase];
    const groups = data[simpsonView];

    stage.innerHTML = groups.map((g) => `
      <div class="simpson-group">
        <div class="simpson-group-head">
          <span class="simpson-group-title">${g.title}</span>
          <span class="simpson-group-meta">${g.meta}</span>
        </div>
        ${g.rows.map((r) => `
          <div class="bar-row">
            <span class="bar-label">${r.label}</span>
            <div class="bar-track"><div class="bar-fill ${r.cls}" style="width:${r.val}%"></div></div>
            <span class="bar-value">${r.text}</span>
          </div>
        `).join("")}
      </div>
    `).join("");

    expl.innerHTML = `<div class="callout-title">${simpsonView === "combined" ? "表面結論" : "真相解析"}</div>` +
      (simpsonView === "combined" ? data.combinedNote : data.splitNote);
  }

  function initSimpsonLab() {
    const caseBtns = document.querySelectorAll(".simpson-case-btn");
    const viewBtns = document.querySelectorAll(".simpson-view-btn");
    caseBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        simpsonCase = btn.dataset.case;
        caseBtns.forEach((b) => b.classList.toggle("active", b === btn));
        markLabVisited("lab-2a");
        renderSimpson();
      });
    });
    viewBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        simpsonView = btn.dataset.view;
        viewBtns.forEach((b) => {
          b.classList.toggle("active", b === btn);
          b.classList.toggle("btn-primary", b === btn);
        });
        markLabVisited("lab-2a");
        renderSimpson();
      });
    });
    renderSimpson();
  }

  /* ---------------------------------------------------------
     LAB 2B: Measurement Error Simulator (Bias vs Random)
     --------------------------------------------------------- */
  let measureMode = "bias";
  let measurements = [];
  const MEASURE_MODES = {
    bias: {
      name: "永遠 +3 磅的體重計",
      trueVal: 150,
      bias: 3,
      sd: 0.08,
      unit: "磅",
      min: 142, max: 158,
      verdict: "<strong>有偏差、100% 可靠、有效：</strong>每次都多出 3 磅，就算重複量 50 次取平均，平均值還是卡在 153 磅！<strong>偏差靠換好器具，平均救不了。</strong>"
    },
    random: {
      name: "會上下跳動的體重計",
      trueVal: 150,
      bias: 0,
      sd: 2.6,
      unit: "磅",
      min: 142, max: 158,
      verdict: "<strong>無偏差、不太可靠、但仍有效：</strong>單次讀數上下亂跳，但試試按「量 50 次取平均」，平均值會非常貼近真正值 150 磅！<strong>隨機誤差靠重複量取平均。</strong>"
    },
    atomic: {
      name: "全球 200+ 個原子鐘取平均",
      trueVal: 150,
      bias: 0,
      sd: 0.55,
      unit: "單位秒",
      min: 142, max: 158,
      verdict: "<strong>高可靠、無明顯偏差：</strong>個別原子鐘仍有極微小誤差，透過全球 200 多個原子鐘取平均，準確度可達六百萬年才差一秒。"
    },
    invalid: {
      name: "布洛卡鉛彈量頭顱（測智力）",
      trueVal: 150,
      bias: -4.2,
      sd: 0.25,
      unit: "頭顱體積",
      min: 142, max: 158,
      verdict: "<strong>很可靠，但對「智力」完全無效！</strong>倒滿小鉛彈秤重可以非常穩定地量出頭顱體積，但頭顱大小與智力無關（<strong>可靠 ≠ 有效</strong>）。"
    }
  };

  function drawMeasureCanvas() {
    const canvas = document.getElementById("measure-canvas");
    const setup = setupCanvas(canvas);
    if (!setup) return;
    const { ctx, w, h } = setup;
    ctx.clearRect(0, 0, w, h);

    const cfg = MEASURE_MODES[measureMode];
    const padL = 46, padR = 24, padT = 26, padB = 38;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const toX = (v) => padL + ((v - cfg.min) / (cfg.max - cfg.min)) * plotW;

    // Background band
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(padL, padT, plotW, plotH);
    ctx.strokeStyle = "#CFD9E4";
    ctx.strokeRect(padL, padT, plotW, plotH);

    // Axis ticks
    ctx.font = "500 11.5px 'JetBrains Mono', monospace";
    ctx.fillStyle = "#475569";
    ctx.textAlign = "center";
    for (let v = cfg.min; v <= cfg.max; v += 2) {
      const gx = toX(v);
      ctx.strokeStyle = "#E9EFF5";
      ctx.beginPath();
      ctx.moveTo(gx, padT);
      ctx.lineTo(gx, padT + plotH);
      ctx.stroke();
      ctx.fillText(String(v), gx, padT + plotH + 18);
    }

    // True value vertical dashed line
    const tx = toX(cfg.trueVal);
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = "#0E2238";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tx, padT - 4);
    ctx.lineTo(tx, padT + plotH);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = "#0E2238";
    ctx.font = "700 12px 'Noto Sans TC', sans-serif";
    ctx.fillText(`真正值 (${cfg.trueVal})`, tx, padT - 9);

    // Draw individual measurements
    measurements.forEach((m, i) => {
      const jitterY = padT + 18 + ((i * 37) % Math.max(20, plotH - 36));
      const mx = Math.max(padL + 4, Math.min(padL + plotW - 4, toX(m)));
      ctx.beginPath();
      ctx.arc(mx, jitterY, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(13, 122, 95, 0.65)";
      ctx.fill();
      ctx.strokeStyle = "#095E49";
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    // Draw sample average line if >=1
    const statsEl = document.getElementById("measure-stats");
    const verdictEl = document.getElementById("measure-verdict");
    if (measurements.length > 0) {
      const avg = measurements.reduce((a, b) => a + b, 0) / measurements.length;
      const ax = Math.max(padL, Math.min(padL + plotW, toX(avg)));
      ctx.strokeStyle = "#C8431A";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(ax, padT);
      ctx.lineTo(ax, padT + plotH);
      ctx.stroke();

      ctx.fillStyle = "#C8431A";
      ctx.beginPath();
      ctx.arc(ax, padT + plotH / 2, 6, 0, Math.PI * 2);
      ctx.fill();

      const diff = (avg - cfg.trueVal).toFixed(2);
      statsEl.innerHTML = `${cfg.name} · 已量測 <span class="cyan">${measurements.length}</span> 次 · ` +
        `目前平均（橘紅線）：<strong>${avg.toFixed(2)}</strong>（與真正值差距 <span class="cyan">${diff > 0 ? "+" : ""}${diff}</span>）`;
    } else {
      statsEl.innerHTML = `${cfg.name} · 尚未量測（點擊上方「量 1 次 / 量 10 次 / 量 50 次取平均」）`;
    }
    verdictEl.innerHTML = cfg.verdict;
  }

  function addMeasurements(count, track = true) {
    const cfg = MEASURE_MODES[measureMode];
    for (let i = 0; i < count; i++) {
      measurements.push(randNormal(cfg.trueVal + cfg.bias, cfg.sd));
    }
    if (measurements.length > 200) measurements = measurements.slice(-200);
    if (track) markLabVisited("lab-2b");
    drawMeasureCanvas();
  }

  function initMeasureLab() {
    const modeBtns = document.querySelectorAll(".measure-mode-btn");
    modeBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        measureMode = btn.dataset.mode;
        measurements = [];
        modeBtns.forEach((b) => b.classList.toggle("active", b === btn));
        markLabVisited("lab-2b");
        addMeasurements(8, true);
      });
    });
    document.getElementById("btn-measure-1").addEventListener("click", () => addMeasurements(1, true));
    document.getElementById("btn-measure-10").addEventListener("click", () => addMeasurements(10, true));
    document.getElementById("btn-measure-50").addEventListener("click", () => addMeasurements(50, true));
    document.getElementById("btn-measure-clear").addEventListener("click", () => {
      measurements = [];
      drawMeasureCanvas();
    });
    addMeasurements(8, false);
  }

  /* ---------------------------------------------------------
     LAB 3A: Interactive Scatter, Least Squares & Outliers
     --------------------------------------------------------- */
  const SCATTER_PRESETS = {
    ads: {
      xLabel: "廣告費用 x (萬元)",
      yLabel: "銷售量 y (輛)",
      xMin: 250, xMax: 1550, yMin: 500, yMax: 2500,
      points: [
        [400, 810], [500, 995], [600, 1140], [720, 1275], [830, 1340],
        [950, 1510], [1060, 1700], [1100, 1805], [1230, 2005], [1300, 2205]
      ],
      note: "<strong>強正相關（接近簡報例 y = 1.425x + 237）：</strong>資料點緊貼迴歸直線，可放心用廣告費用來預測銷售量。"
    },
    immigration: {
      xLabel: "許可定居人數 X",
      yLabel: "遭收容人數 Y",
      xMin: 0, xMax: 30000, yMin: -600, yMax: 4000,
      basePoints: [
        [3400, 1160], [3600, 1320], [3900, 1550], [4100, 1750], [4200, 1650],
        [4300, 3230], [4500, 3450], [4700, 2230], [5500, 1520], [6100, 2030],
        [7200, 1790], [8300, 1080], [8400, 420], [8500, 270], [8900, 180], [9900, 210]
      ],
      outliers: [
        [13500, 200], [28200, 170]
      ],
      note: "<strong>極端離群點的威力！</strong>取消勾選上方「納入右側 2 個極端點」，觀察斜率如何從約 <code>-0.097</code>（圖 6.15）瞬間變陡超過三倍成為約 <code>-0.316</code>（圖 6.16）！"
    },
    parabola: {
      xLabel: "解釋變數 X",
      yLabel: "反應變數 Y",
      xMin: -6, xMax: 6, yMin: -2, yMax: 30,
      points: [
        [-5, 25], [-4, 16], [-3, 9], [-2, 4], [-1, 1],
        [0, 0], [1, 1], [2, 4], [3, 9], [4, 16], [5, 25]
      ],
      note: "<strong>必考陷阱：ρ ≈ 0 但高度相關！</strong>完美的 U 型拋物線具有明確的非線性關係，但皮爾森相關係數卻是 <code>0</code>。所以一定要<strong>先畫散佈圖</strong>！"
    },
    random: {
      xLabel: "變數 X",
      yLabel: "變數 Y",
      xMin: 0, xMax: 100, yMin: 0, yMax: 100,
      points: [
        [12, 74], [19, 32], [25, 86], [31, 52], [38, 19],
        [45, 79], [52, 44], [58, 91], [63, 28], [71, 64],
        [79, 82], [84, 37], [91, 58], [49, 25], [28, 61]
      ],
      note: "<strong>無明顯線性相關：</strong>點雲均勻四散，沒有上升或下降趨勢，迴歸直線幾乎呈現水平，預測力極低。"
    }
  };

  let scatterPreset = "ads";
  let includeOutliers = true;
  let showResiduals = true;
  let scatterPoints = [];
  let scatterBounds = null;

  function loadScatterPoints() {
    const p = SCATTER_PRESETS[scatterPreset];
    if (scatterPreset === "immigration") {
      scatterPoints = p.basePoints.map((pt) => [...pt]);
      if (includeOutliers) {
        scatterPoints.push(...p.outliers.map((pt) => [...pt]));
      }
    } else {
      scatterPoints = p.points.map((pt) => [...pt]);
    }
  }

  function calcOLS(pts) {
    const n = pts.length;
    if (n < 2) return null;
    const meanX = pts.reduce((a, p) => a + p[0], 0) / n;
    const meanY = pts.reduce((a, p) => a + p[1], 0) / n;
    let sxx = 0, syy = 0, sxy = 0;
    pts.forEach(([x, y]) => {
      const dx = x - meanX;
      const dy = y - meanY;
      sxx += dx * dx;
      syy += dy * dy;
      sxy += dx * dy;
    });
    const cov = sxy / (n - 1);
    const stdX = Math.sqrt(sxx / (n - 1));
    const stdY = Math.sqrt(syy / (n - 1));
    const rho = (stdX > 0 && stdY > 0) ? cov / (stdX * stdY) : 0;
    const b = sxx > 0 ? sxy / sxx : 0;
    const a = meanY - b * meanX;
    let sse = 0;
    pts.forEach(([x, y]) => {
      const err = y - (a + b * x);
      sse += err * err;
    });
    return { cov, rho, a, b, sse };
  }

  function drawScatter() {
    const canvas = document.getElementById("scatter-canvas");
    const setup = setupCanvas(canvas);
    if (!setup) return;
    const { ctx, w, h } = setup;
    ctx.clearRect(0, 0, w, h);

    const cfg = SCATTER_PRESETS[scatterPreset];
    let xMin = cfg.xMin, xMax = cfg.xMax;
    if (scatterPreset === "immigration" && !includeOutliers) {
      xMax = 12000;
    }
    const yMin = cfg.yMin, yMax = cfg.yMax;
    const padL = 56, padR = 20, padT = 20, padB = 42;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    scatterBounds = { xMin, xMax, yMin, yMax, padL, padR, padT, padB, plotW, plotH, w, h };

    const toX = (x) => padL + ((x - xMin) / (xMax - xMin)) * plotW;
    const toY = (y) => padT + plotH - ((y - yMin) / (yMax - yMin)) * plotH;

    // White plot surface
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(padL, padT, plotW, plotH);

    // Grid ticks (5x5)
    ctx.font = "500 11px 'JetBrains Mono', monospace";
    ctx.fillStyle = "#475569";
    for (let i = 0; i <= 4; i++) {
      const xv = xMin + (xMax - xMin) * (i / 4);
      const px = toX(xv);
      ctx.strokeStyle = "#E9EFF5";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(px, padT); ctx.lineTo(px, padT + plotH); ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillText(Math.round(xv).toLocaleString("en-US"), px, padT + plotH + 16);

      const yv = yMin + (yMax - yMin) * (i / 4);
      const py = toY(yv);
      ctx.beginPath(); ctx.moveTo(padL, py); ctx.lineTo(padL + plotW, py); ctx.stroke();
      ctx.textAlign = "right";
      ctx.fillText(Math.round(yv).toLocaleString("en-US"), padL - 7, py + 4);
    }

    // Plot border
    ctx.strokeStyle = "#9FB1C4";
    ctx.lineWidth = 1.25;
    ctx.strokeRect(padL, padT, plotW, plotH);

    // Axis titles
    ctx.fillStyle = "#0E2238";
    ctx.font = "700 12px 'Noto Sans TC', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(cfg.xLabel, padL + plotW / 2, h - 8);
    ctx.save();
    ctx.translate(14, padT + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(cfg.yLabel, 0, 0);
    ctx.restore();

    const ols = calcOLS(scatterPoints);
    if (ols) {
      // Residuals
      if (showResiduals) {
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = "rgba(185, 28, 28, 0.55)";
        ctx.lineWidth = 1.4;
        scatterPoints.forEach(([x, y]) => {
          const yhat = ols.a + ols.b * x;
          ctx.beginPath();
          ctx.moveTo(toX(x), toY(y));
          ctx.lineTo(toX(x), toY(yhat));
          ctx.stroke();
        });
        ctx.restore();
      }

      // Regression line clipped inside plot box
      ctx.save();
      ctx.beginPath();
      ctx.rect(padL, padT, plotW, plotH);
      ctx.clip();
      ctx.strokeStyle = "#C8431A";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(toX(xMin), toY(ols.a + ols.b * xMin));
      ctx.lineTo(toX(xMax), toY(ols.a + ols.b * xMax));
      ctx.stroke();
      ctx.restore();

      // Update readouts
      const bStr = Math.abs(ols.b) < 1 ? ols.b.toFixed(3) : ols.b.toFixed(2);
      const aSign = ols.a >= 0 ? "+" : "−";
      document.getElementById("scatter-eq").textContent = `y = ${bStr}x ${aSign} ${Math.abs(ols.a).toFixed(1)}`;
      document.getElementById("scatter-rho").textContent = ols.rho.toFixed(3);
      document.getElementById("scatter-cov").textContent = Math.abs(ols.cov) >= 1000
        ? Math.round(ols.cov).toLocaleString("en-US")
        : ols.cov.toFixed(1);
      document.getElementById("scatter-sse").textContent = Math.round(ols.sse).toLocaleString("en-US");
    }

    // Points
    scatterPoints.forEach(([x, y]) => {
      const isOutlierPt = scatterPreset === "immigration" && x > 12000;
      const px = toX(x);
      const py = toY(y);
      ctx.beginPath();
      ctx.arc(px, py, isOutlierPt ? 6.5 : 5, 0, Math.PI * 2);
      ctx.fillStyle = isOutlierPt ? "#F59E0B" : "#1B5FD9";
      ctx.fill();
      ctx.strokeStyle = "#0E2238";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    });

    document.getElementById("scatter-note").innerHTML = cfg.note;
  }

  function updateAdsPrediction() {
    const xVal = Number(document.getElementById("ads-x-input").value || 0);
    const yPred = 1.425 * xVal + 237;
    document.getElementById("ads-y-output").textContent = `${Math.round(yPred).toLocaleString("en-US")} 輛`;
  }

  function initScatterLab() {
    const presetBtns = document.querySelectorAll(".scatter-preset-btn");
    const outlierWrap = document.getElementById("scatter-outlier-wrap");
    const outlierToggle = document.getElementById("scatter-outlier-toggle");
    const resToggle = document.getElementById("scatter-residual-toggle");
    const adsWrap = document.getElementById("ads-predict-wrap");
    const canvas = document.getElementById("scatter-canvas");

    presetBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        scatterPreset = btn.dataset.preset;
        presetBtns.forEach((b) => b.classList.toggle("active", b === btn));
        outlierWrap.style.display = scatterPreset === "immigration" ? "inline-flex" : "none";
        adsWrap.style.display = scatterPreset === "ads" ? "block" : "none";
        loadScatterPoints();
        markLabVisited("lab-3a");
        drawScatter();
      });
    });

    outlierToggle.addEventListener("change", () => {
      includeOutliers = outlierToggle.checked;
      loadScatterPoints();
      markLabVisited("lab-3a");
      drawScatter();
    });
    resToggle.addEventListener("change", () => {
      showResiduals = resToggle.checked;
      drawScatter();
    });
    document.getElementById("btn-scatter-reset").addEventListener("click", () => {
      loadScatterPoints();
      drawScatter();
    });
    document.getElementById("ads-x-input").addEventListener("input", updateAdsPrediction);

    // Click to add point
    canvas.addEventListener("click", (e) => {
      if (!scatterBounds) return;
      const rect = canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const { xMin, xMax, yMin, yMax, padL, padT, plotW, plotH } = scatterBounds;
      if (cx < padL || cx > padL + plotW || cy < padT || cy > padT + plotH) return;
      const x = xMin + ((cx - padL) / plotW) * (xMax - xMin);
      const y = yMin + ((padT + plotH - cy) / plotH) * (yMax - yMin);
      scatterPoints.push([x, y]);
      markLabVisited("lab-3a");
      drawScatter();
    });
    canvas.style.cursor = "crosshair";

    loadScatterPoints();
    updateAdsPrediction();
    drawScatter();
  }

  /* ---------------------------------------------------------
     LAB 4A: Repeated Confidence Interval Sampling Simulator
     --------------------------------------------------------- */
  let ciLevel = 0.95;
  let ciN = 912;
  let ciTrueP = 0.67;
  let ciHistory = [];
  const Z_MAP = { 0.90: 1.645, 0.95: 1.96, 0.99: 2.576 };

  function drawCiBatch(count, track = true) {
    const z = Z_MAP[ciLevel];
    for (let i = 0; i < count; i++) {
      let hits = 0;
      for (let j = 0; j < ciN; j++) {
        if (Math.random() < ciTrueP) hits++;
      }
      const pHat = hits / ciN;
      const se = Math.sqrt(Math.max(pHat * (1 - pHat), 1e-6) / ciN);
      const lo = pHat - z * se;
      const hi = pHat + z * se;
      const captured = lo <= ciTrueP && ciTrueP <= hi;
      ciHistory.push({ pHat, lo, hi, captured });
    }
    if (track) markLabVisited("lab-4a");
    renderCiSim();
  }

  function renderCiSim() {
    const canvas = document.getElementById("ci-sim-canvas");
    const setup = setupCanvas(canvas);
    if (!setup) return;
    const { ctx, w, h } = setup;
    ctx.clearRect(0, 0, w, h);

    const padL = 24, padR = 24, padT = 28, padB = 30;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const minP = 0.48, maxP = 0.86;
    const toX = (p) => padL + ((p - minP) / (maxP - minP)) * plotW;

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(padL, padT, plotW, plotH);
    ctx.strokeStyle = "#CFD9E4";
    ctx.strokeRect(padL, padT, plotW, plotH);

    // Axis ticks
    ctx.font = "500 11px 'JetBrains Mono', monospace";
    ctx.fillStyle = "#475569";
    ctx.textAlign = "center";
    for (let p = 0.50; p <= 0.851; p += 0.05) {
      const px = toX(p);
      ctx.strokeStyle = "#E9EFF5";
      ctx.beginPath(); ctx.moveTo(px, padT); ctx.lineTo(px, padT + plotH); ctx.stroke();
      ctx.fillText(p.toFixed(2), px, padT + plotH + 17);
    }

    // Draw latest up to 50 intervals clearly
    const shown = ciHistory.slice(-50);
    const rowStep = shown.length > 0 ? plotH / (shown.length + 1) : 10;
    shown.forEach((it, i) => {
      const y = padT + rowStep * (i + 1);
      const x1 = Math.max(padL, toX(it.lo));
      const x2 = Math.min(padL + plotW, toX(it.hi));
      const xm = Math.max(padL, Math.min(padL + plotW, toX(it.pHat)));

      ctx.strokeStyle = it.captured ? "#1B5FD9" : "#C8431A";
      ctx.lineWidth = it.captured ? 1.8 : 2.5;
      ctx.beginPath();
      ctx.moveTo(x1, y);
      ctx.lineTo(x2, y);
      ctx.stroke();

      ctx.fillStyle = it.captured ? "#1B5FD9" : "#C8431A";
      ctx.beginPath();
      ctx.arc(xm, y, 2.6, 0, Math.PI * 2);
      ctx.fill();
    });

    // True p dashed line
    const tx = toX(ciTrueP);
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = "#0E2238";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tx, padT - 4);
    ctx.lineTo(tx, padT + plotH);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = "#0E2238";
    ctx.font = "700 12px 'Noto Sans TC', sans-serif";
    ctx.fillText(`真實母體 p = ${ciTrueP}`, tx, padT - 10);

    // Stats
    const total = ciHistory.length;
    const hit = ciHistory.filter((it) => it.captured).length;
    const miss = total - hit;
    document.getElementById("ci-total").textContent = total.toLocaleString("en-US");
    document.getElementById("ci-hit").textContent = hit.toLocaleString("en-US");
    document.getElementById("ci-miss").textContent = miss.toLocaleString("en-US");
    document.getElementById("ci-rate").textContent = total > 0 ? `${((hit / total) * 100).toFixed(1)}%` : "—";
    document.getElementById("ci-true-p-label").textContent = `${Math.round(ciLevel * 100)}%`;
  }

  function initCiSimLab() {
    document.querySelectorAll(".ci-level-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        ciLevel = Number(btn.dataset.level);
        document.querySelectorAll(".ci-level-btn").forEach((b) => b.classList.toggle("active", b === btn));
        ciHistory = [];
        drawCiBatch(25);
      });
    });
    document.querySelectorAll(".ci-n-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        ciN = Number(btn.dataset.n);
        document.querySelectorAll(".ci-n-btn").forEach((b) => {
          b.classList.toggle("active", b === btn);
          b.classList.toggle("btn-u4", b === btn);
        });
        ciHistory = [];
        drawCiBatch(25);
      });
    });
    document.getElementById("btn-ci-draw-20").addEventListener("click", () => drawCiBatch(20, true));
    document.getElementById("btn-ci-draw-100").addEventListener("click", () => drawCiBatch(100, true));
    document.getElementById("btn-ci-clear").addEventListener("click", () => {
      ciHistory = [];
      renderCiSim();
    });
    drawCiBatch(25, false);
  }

  /* ---------------------------------------------------------
     LAB 4B: Central Limit Theorem (CLT) Live Simulator
     --------------------------------------------------------- */
  let cltShape = "ushape";
  let cltN = 30;
  let cltParentSamples = [];
  let cltMeans = [];

  function sampleFromShape(shape) {
    const u = Math.random();
    if (shape === "uniform") return u;
    if (shape === "right") return Math.pow(u, 2.8); // skewed right (most near 0)
    if (shape === "left") return 1 - Math.pow(u, 2.8); // skewed left (most near 1)
    // U-shape (Arcsine / bimodal at 0 and 1)
    return 0.5 - 0.5 * Math.cos(Math.PI * u);
  }

  function runClt() {
    cltParentSamples = [];
    for (let i = 0; i < 2000; i++) cltParentSamples.push(sampleFromShape(cltShape));
    cltMeans = [];
    for (let s = 0; s < 500; s++) {
      let sum = 0;
      for (let i = 0; i < cltN; i++) sum += sampleFromShape(cltShape);
      cltMeans.push(sum / cltN);
    }
    const mu = cltParentSamples.reduce((a, b) => a + b, 0) / cltParentSamples.length;
    const variance = cltParentSamples.reduce((a, b) => a + (b - mu) * (b - mu), 0) / cltParentSamples.length;
    const se = Math.sqrt(variance / cltN);

    document.getElementById("clt-mu").textContent = mu.toFixed(3);
    document.getElementById("clt-se").textContent = se.toFixed(3);
    document.getElementById("clt-n-badge").textContent = `n = ${cltN}`;
    document.getElementById("clt-note").textContent = cltN >= 30
      ? "n ≥ 30：不論母體長得多歪，樣本平均數分布已經變成漂亮的鐘形常態分布！"
      : "n 較小：抽樣分布仍看得出母體原本的形狀。試試把 n 調到 30 看看變化！";

    drawHistogram("clt-parent-canvas", cltParentSamples, "#64748B", mu);
    drawHistogram("clt-sample-canvas", cltMeans, "#B45309", mu);
  }

  function drawHistogram(canvasId, data, barColor, meanLine) {
    const canvas = document.getElementById(canvasId);
    const setup = setupCanvas(canvas);
    if (!setup) return;
    const { ctx, w, h } = setup;
    ctx.clearRect(0, 0, w, h);

    const bins = 20;
    const counts = new Array(bins).fill(0);
    data.forEach((v) => {
      const idx = Math.min(bins - 1, Math.max(0, Math.floor(v * bins)));
      counts[idx]++;
    });
    const maxC = Math.max(...counts, 1);

    const padL = 20, padR = 20, padT = 18, padB = 28;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const barW = plotW / bins;

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(padL, padT, plotW, plotH);

    counts.forEach((c, i) => {
      const bh = (c / maxC) * (plotH - 8);
      ctx.fillStyle = barColor;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(padL + i * barW + 1, padT + plotH - bh, Math.max(1, barW - 2), bh);
    });
    ctx.globalAlpha = 1;

    // Mean line
    const mx = padL + meanLine * plotW;
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = "#0E2238";
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(mx, padT); ctx.lineTo(mx, padT + plotH); ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = "#9FB1C4";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(padL, padT, plotW, plotH);

    ctx.fillStyle = "#475569";
    ctx.font = "500 11px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText("0.0", padL, padT + plotH + 17);
    ctx.fillText("0.5", padL + plotW / 2, padT + plotH + 17);
    ctx.fillText("1.0", padL + plotW, padT + plotH + 17);
  }

  function initCltLab() {
    document.querySelectorAll(".clt-shape-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        cltShape = btn.dataset.shape;
        document.querySelectorAll(".clt-shape-btn").forEach((b) => b.classList.toggle("active", b === btn));
        markLabVisited("lab-4b");
        runClt();
      });
    });
    document.querySelectorAll(".clt-n-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        cltN = Number(btn.dataset.n);
        document.querySelectorAll(".clt-n-btn").forEach((b) => {
          b.classList.toggle("active", b === btn);
          b.classList.toggle("btn-u4", b === btn);
        });
        markLabVisited("lab-4b");
        runClt();
      });
    });
    document.getElementById("btn-clt-run").addEventListener("click", () => {
      markLabVisited("lab-4b");
      runClt();
    });
    runClt();
  }

  /* ---------------------------------------------------------
     LAB 4C: Proportion 95% CI Calculator
     --------------------------------------------------------- */
  function updateCiCalc() {
    let p = parseFloat(document.getElementById("ci-calc-p").value);
    let n = parseInt(document.getElementById("ci-calc-n").value, 10);
    if (isNaN(p)) p = 0.67;
    if (isNaN(n)) n = 912;
    p = Math.max(0.01, Math.min(0.99, p));
    n = Math.max(5, Math.min(10000, n));

    document.getElementById("ci-calc-p-label").textContent = p.toFixed(2);
    const q = 1 - p;
    const se = Math.sqrt((p * q) / n);
    const moe = 2 * se;
    const lo = Math.max(0, p - moe);
    const hi = Math.min(1, p + moe);

    document.getElementById("ci-calc-result").textContent = `(${lo.toFixed(3)}, ${hi.toFixed(3)})`;
    document.getElementById("ci-calc-steps").innerHTML =
      `${p.toFixed(2)} ± 2 × √(${p.toFixed(2)} × ${q.toFixed(2)} / ${n})<br>` +
      `= ${p.toFixed(2)} ± 2(${se.toFixed(5)})<br>` +
      `= ${p.toFixed(2)} ± ${moe.toFixed(5)}（約 ±${(moe * 100).toFixed(2)}%）`;

    const span = document.getElementById("ci-calc-span");
    const dot = document.getElementById("ci-calc-dot");
    span.style.left = (lo * 100) + "%";
    span.style.width = Math.max(0.8, (hi - lo) * 100) + "%";
    dot.style.left = (p * 100) + "%";

    const np = n * p;
    const nq = n * q;
    const condBox = document.getElementById("ci-calc-conditions");
    const ok = np >= 5 && nq >= 5;
    condBox.className = "callout " + (ok ? "ok" : "alert");
    condBox.innerHTML = `<div class="callout-title">${ok ? "符合大樣本近似條件" : "不符合大樣本條件！"}</div>` +
      `<code>n·p̂ = ${np.toFixed(1)}</code>、<code>n·(1-p̂) = ${nq.toFixed(1)}</code>。` +
      (ok
        ? `兩者皆 ≥ 5（建議母體至少是 ${ (n * 10).toLocaleString("en-US") } 以上），可安心使用近似 95% 信賴區間。`
        : "兩者必須皆 ≥ 5（另有人建議 n ≥ 30），否則不可套用常態近似！");
  }

  function initCiCalc() {
    const pRange = document.getElementById("ci-calc-p-range");
    const pNum = document.getElementById("ci-calc-p");
    const nInput = document.getElementById("ci-calc-n");
    const presets = document.querySelectorAll(".ci-calc-preset");

    pRange.addEventListener("input", () => {
      pNum.value = pRange.value;
      presets.forEach((b) => b.classList.remove("active", "btn-u4"));
      markLabVisited("lab-4c");
      updateCiCalc();
    });
    pNum.addEventListener("input", () => {
      pRange.value = pNum.value;
      presets.forEach((b) => b.classList.remove("active", "btn-u4"));
      markLabVisited("lab-4c");
      updateCiCalc();
    });
    nInput.addEventListener("input", () => {
      presets.forEach((b) => b.classList.remove("active", "btn-u4"));
      markLabVisited("lab-4c");
      updateCiCalc();
    });
    presets.forEach((btn) => {
      btn.addEventListener("click", () => {
        pRange.value = btn.dataset.p;
        pNum.value = btn.dataset.p;
        nInput.value = btn.dataset.n;
        presets.forEach((b) => {
          b.classList.toggle("active", b === btn);
          b.classList.toggle("btn-u4", b === btn);
        });
        markLabVisited("lab-4c");
        updateCiCalc();
      });
    });
    updateCiCalc();
  }

  /* ---------------------------------------------------------
     EXAM ZONE: 10 Traps Checklist
     --------------------------------------------------------- */
  const TRAPS = [
    ["人數多不等於可信", "10 萬人網路投票仍是「自願樣本」，偏差再大樣本也救不了；1,000 人機率抽樣才具代表性。"],
    ["系統抽樣怕週期排列", "若名單與抽樣間隔 k 有關（如每班依矮→高排），會造成嚴重系統偏差。"],
    ["分層 vs. 集體口訣別背反", "分層＝層內像、層間異（每層都抽）；集體＝群內異、群間像（隨機抽幾群全查）。"],
    ["P 值不是 H₀ 為真的機率", "P 值是「假設 H₀ 成立下」，出現手中樣本及更極端結果的機率總和。"],
    ["隱藏變數 vs. 混淆變數", "隱藏變數可與解釋變數區分（未列入）；混淆變數與解釋變數綁在一起分不開。"],
    ["辛普森悖論", "因隱藏變數影響，合併總表與分組比較的結論可能完全相反。"],
    ["比率比計數更有效", "比公路安全看「每億英里死亡率」，別只看死亡人數總數。"],
    ["偏差 ≠ 不可靠；可靠 ≠ 有效", "永遠多 3 磅的體重計「有偏差卻 100% 可靠」；鉛彈量頭顱測智力「可靠卻無效」。"],
    ["ρ ≈ 0 不代表兩變數無關", "相關係數只量「線性」關係，U 型拋物線 ρ ≈ 0 但關係明確，一定要先畫散佈圖！"],
    ["95% 信賴區間的頻率意義", "母體參數固定不變；95% 是指重複抽樣建立很多區間時，長期約 95% 會涵蓋真值。"]
  ];

  function renderTraps() {
    const wrap = document.getElementById("trap-checklist");
    wrap.innerHTML = "";
    TRAPS.forEach(([title, desc], idx) => {
      const checked = appState.trapsChecked.includes(idx);
      const label = document.createElement("label");
      label.className = "trap-item" + (checked ? " checked" : "");
      label.innerHTML = `<input type="checkbox" data-idx="${idx}" ${checked ? "checked" : ""}>` +
        `<span class="trap-text"><strong>${title}：</strong>${desc}</span>`;
      const cb = label.querySelector("input");
      cb.addEventListener("change", () => {
        if (cb.checked) {
          if (!appState.trapsChecked.includes(idx)) appState.trapsChecked.push(idx);
        } else {
          appState.trapsChecked = appState.trapsChecked.filter((i) => i !== idx);
        }
        label.classList.toggle("checked", cb.checked);
        document.getElementById("trap-count").textContent = `${appState.trapsChecked.length} / ${TRAPS.length}`;
        saveState();
      });
      wrap.appendChild(label);
    });
    document.getElementById("trap-count").textContent = `${appState.trapsChecked.length} / ${TRAPS.length}`;
  }

  /* ---------------------------------------------------------
     EXAM ZONE: 14 Flashcards
     --------------------------------------------------------- */
  const FLASHCARDS = [
    ["單元一 · 抽樣", "母體參數 vs. 樣本統計量", "參數（p, μ）描述母體，是固定但通常未知的數字；統計量（p̂, x̄）由樣本算出，會隨抽樣改變，用來估計未知參數。"],
    ["單元一 · 抽樣", "方便抽樣 / 自願樣本", "典型壞樣本（非機率抽樣）。如街頭隨便問人、網路投票、Call-in。容易產生系統偏差，樣本再大也不具代表性。"],
    ["單元一 · 抽樣", "分層隨機抽樣", "層內相似度高、層間差異大。先依特性分層，再於「每一層內」做簡單隨機抽樣，可降低抽樣誤差。"],
    ["單元一 · 抽樣", "誤差界限速算公式", "在簡單隨機樣本比例估計與 95% 信心水準下，誤差界限大約等於 1 / √n。例如 n=1,068 時約 ±3.06%。"],
    ["單元二 · 實驗", "雙盲實驗 (Double-blind)", "受試者與醫師（執行者）都不知道誰拿到哪種處理，可同時排除心理預期與判定上的偏誤。"],
    ["單元二 · 實驗", "安慰劑效應", "許多病人對任何治療都會產生正面心理反應，因此對照組也必須「假裝」接受無效成分的處理，才能公正比較。"],
    ["單元二 · 實驗", "P 值 (p-value)", "在虛無假設 H₀（無差異）成立的前提下，看到手中樣本及「比它更極端」的所有結果的機率總和。越小越能拒絕 H₀。"],
    ["單元二 · 實驗", "辛普森悖論", "由於隱藏變數未被納入，導致「合併總表」與「拆開分組」得到的比較結論完全相反（如入學審核男/女通過率）。"],
    ["單元二 · 實驗", "依控制因素分組 (Blocking)", "先依已知的干擾因子分區（如商業、工業、文教、農村），再於「每一區內」隨機分配處理，將地區影響鎖在區內。"],
    ["單元二 · 實驗", "偏差 vs. 隨機誤差", "偏差是系統性偏高或偏低，靠換好器具（平均救不了）；隨機誤差是上下跳動，靠重複量取平均降低（提高可靠度）。"],
    ["單元三 · 相關迴歸", "皮爾森 vs. 斯皮爾曼", "皮爾森相關係數適用數值資料；斯皮爾曼等級相關係數適用順序尺度（等級、排名）。"],
    ["單元三 · 相關迴歸", "最小平方法", "尋找迴歸直線 y = a + bx，使所有點到直線的垂直距離（誤差）平方和最小；平方是為了避免正負誤差互相抵消。"],
    ["單元四 · 信賴區間", "中央極限定理 (CLT)", "即使母體不是常態，只要樣本夠大（一般 n ≥ 30），樣本平均數 x̄ 的抽樣分布仍會趨近常態 N(μ, σ²/n)。"],
    ["單元四 · 信賴區間", "比例近似 95% 信賴區間", "p̂ ± 2√(p̂(1-p̂)/n)。使用條件：n·p̂ ≥ 5 且 n(1-p̂) ≥ 5（或 n ≥ 30），且母體至少是樣本的 10 倍大。"]
  ];

  let fcIndex = 0;
  function renderFlashcard() {
    const [tag, front, back] = FLASHCARDS[fcIndex];
    const card = document.getElementById("flashcard-el");
    card.classList.remove("is-flipped");
    document.getElementById("flashcard-tag").textContent = tag;
    document.getElementById("flashcard-tag-back").textContent = tag;
    document.getElementById("flashcard-front").textContent = front;
    document.getElementById("flashcard-back").textContent = back;
    document.getElementById("flashcard-counter").textContent = `${fcIndex + 1} / ${FLASHCARDS.length}`;
    const isKnown = appState.fcKnown.includes(fcIndex);
    const knownBtn = document.getElementById("btn-fc-known");
    knownBtn.textContent = isKnown ? "已熟記（取消）" : "標記已熟記";
    knownBtn.classList.toggle("btn-primary", !isKnown);
    document.getElementById("fc-known-count").textContent = `已熟記 ${appState.fcKnown.length} / ${FLASHCARDS.length}`;
  }

  function initFlashcards() {
    const card = document.getElementById("flashcard-el");
    card.addEventListener("click", () => card.classList.toggle("is-flipped"));
    document.getElementById("btn-fc-flip").addEventListener("click", () => card.classList.toggle("is-flipped"));
    document.getElementById("btn-fc-prev").addEventListener("click", () => {
      fcIndex = (fcIndex - 1 + FLASHCARDS.length) % FLASHCARDS.length;
      renderFlashcard();
    });
    document.getElementById("btn-fc-next").addEventListener("click", () => {
      fcIndex = (fcIndex + 1) % FLASHCARDS.length;
      renderFlashcard();
    });
    document.getElementById("btn-fc-known").addEventListener("click", () => {
      if (appState.fcKnown.includes(fcIndex)) {
        appState.fcKnown = appState.fcKnown.filter((i) => i !== fcIndex);
      } else {
        appState.fcKnown.push(fcIndex);
      }
      saveState();
      renderFlashcard();
    });
    renderFlashcard();
  }

  /* ---------------------------------------------------------
     EXAM ZONE: 12-Question Mock Exam (Units 1-4 ONLY)
     --------------------------------------------------------- */
  const QUIZ_QUESTIONS = [
    {
      unit: "單元一",
      q: "關於「10 萬人社群網路投票」與「1,000 人簡單隨機機率抽樣」的比較，下列敘述何者正確？",
      opts: [
        "10 萬人樣本大很多，誤差一定比較小、更能代表全體民眾",
        "1,000 人機率抽樣更能代表母體，因為網路投票屬自願樣本，再多人也消不掉系統偏差",
        "只要把網路投票的人數衝到 50 萬人，就可以消除同溫層偏差",
        "兩者的代表性完全相同"
      ],
      ans: 1,
      explain: "人數多不一定可信！自願樣本（網路投票）會吸引意見強烈或同溫層族群，存在嚴重偏差（bias），大樣本只能縮小變異性，無法消除偏差。"
    },
    {
      unit: "單元一",
      q: "某公司欲調查全體員工意見，已知各部門薪資差異極大，但同一部門內部員工狀況非常相似。請問最適合採用哪種抽樣方法以減少抽樣誤差？",
      opts: [
        "方便抽樣",
        "集體抽樣（隨機抽 2 個部門全查）",
        "分層隨機抽樣（以部門分層，每層各做 SRS）",
        "立意選樣"
      ],
      ans: 2,
      explain: "「層內像、層間異」正是分層隨機抽樣的最佳適用時機，每層都抽可以確保各部門代表性並降低抽樣誤差。"
    },
    {
      unit: "單元一",
      q: "使用簡單隨機樣本估計未知母體比例 p，若成功訪問 n = 400 人，依速算公式 95% 誤差界限大約是多少？",
      opts: ["±0.25%", "±2.5%", "±5%", "±10%"],
      ans: 2,
      explain: "速算公式 e ≈ 1 / √n = 1 / √400 = 1 / 20 = 0.05，也就是約 ±5%。"
    },
    {
      unit: "單元二",
      q: "在一項新藥臨床實驗中，受試者與負責評估療效的醫師「都不知道」誰拿到真藥、誰拿到安慰劑。這種設計稱為什麼？",
      opts: ["開放性實驗", "單盲實驗", "雙盲實驗", "系統抽樣"],
      ans: 2,
      explain: "受試者不知道、醫師也不知道，稱為雙盲實驗，可同時排除心理預期與判定偏誤。"
    },
    {
      unit: "單元二",
      q: "在檢定維他命 C 是否有效時，若計算出 P 值非常小，下列哪一個解讀最正確？",
      opts: [
        "維他命 C 沒效（H₀）成立的機率非常高",
        "在「維他命 C 沒效（H₀）」的前提下，出現手中這種差距或更極端結果的機率極低，因此拒絕 H₀",
        "受試者中有極低比例發生安慰劑效應",
        "這代表實驗一定出現汙染"
      ],
      ans: 1,
      explain: "P 值是在 H₀ 成立的前提下，觀察到手中樣本及更極端結果的機率總和。P 值很小，代表單靠運氣很難解釋這份差距，因此傾向拒絕 H₀。"
    },
    {
      unit: "單元二",
      q: "A 醫院整體手術存活率比 B 醫院低，但拆開「重症」與「輕症」分別比較後，A 醫院存活率卻都高於 B 醫院！這是什麼現象？",
      opts: ["安慰劑效應", "中央極限定理", "辛普森悖論", "非抽樣誤差"],
      ans: 2,
      explain: "因為隱藏變數（病情輕重）在兩醫院的比例不同，導致合併總表與分組比較的結論完全相反，這就是辛普森悖論（Simpson's paradox）。"
    },
    {
      unit: "單元二",
      q: "某產品包裝實驗設計了 3 種顏色 × 3 種形狀共 9 種處理，每格至少找 2 家超商，並將「商業、工業、文教、農村」4 個地區分開做隨機分配（每區鎖住地區影響）。總共需要幾家超商？",
      opts: ["18 家", "36 家", "54 家", "72 家"],
      ans: 3,
      explain: "每區 9 種處理 × 每種 2 家 = 18 家；共 4 個地區，18 × 4 = 72 家超商。這就是「依控制因素分組（blocking）」。"
    },
    {
      unit: "單元二",
      q: "某台體重計無論誰站上去，讀數永遠比實際體重少 2 公斤，但同一個人連續量 10 次數字都完全一模一樣。這台體重計用來量體重屬於：",
      opts: [
        "無偏差、不可靠、有效",
        "有偏差、可靠、有效",
        "有偏差、可靠、無效",
        "無偏差、可靠、無效"
      ],
      ans: 1,
      explain: "每次系統性少 2 公斤 →「有偏差」；重複量讀數完全一致 →「可靠」；量體重確實用來測體重 →「有效」。記得：偏差 ≠ 不可靠！"
    },
    {
      unit: "單元三",
      q: "某組資料的散佈圖呈現完美的對稱 U 字形（拋物線），下列哪項推論最正確？",
      opts: [
        "皮爾森相關係數 ρ 一定等於 1",
        "皮爾森相關係數 ρ 接近 0，且代表兩變數毫無關係",
        "皮爾森相關係數 ρ 接近 0，但兩變數仍有明確的非線性關係",
        "應該直接用直線方程式來預測"
      ],
      ans: 2,
      explain: "ρ 只衡量「線性」關係！完美的拋物線會讓正負乘積相互抵消使 ρ ≈ 0，但兩變數明明有高度非線性關係。"
    },
    {
      unit: "單元三",
      q: "關於「相關係數、迴歸直線、最小平方法與離群點」，下列哪一項敘述錯誤？",
      opts: [
        "相關係數把共變異數除以兩個標準差，因此沒有單位，範圍在 -1 到 1 之間",
        "最小平方法是讓每個點到直線垂直距離的「平方和」最小，避免正負誤差抵消",
        "單靠相關係數 ρ 本身就能確認兩變數之間的因果關係",
        "移除橫軸最右側的極端離群點後，迴歸直線的斜率可能會大幅改變"
      ],
      ans: 2,
      explain: "相關不等於因果！兩個變數高相關可能只是同時受到第三個隱藏變數影響，確認因果必須靠隨機分組等實驗設計。"
    },
    {
      unit: "單元四",
      q: "關於詐騙電話調查所得之 95% 信賴區間 (0.639, 0.701)，下列何種解讀最正確？",
      opts: [
        "受訪的 912 位樣本中，有 95% 的人回答接到過詐騙電話",
        "如果用相同抽樣方法重複進行很多次，長期而言約有 95% 產生的區間會包含真實母體比例 p",
        "同一份樣本下，若改用 99% 信心水準，信賴區間會變得更窄",
        "母體比例 p 每次抽樣都會跟著改變"
      ],
      ans: 1,
      explain: "母體參數 p 是固定的；抽樣前區間是隨機區間，95% 指的是長期重複抽樣涵蓋真值的比例。提高信心水準（95% → 99%）區間會變寬。"
    },
    {
      unit: "單元四",
      q: "下列哪一種情況下，樣本平均數 X̄ 的抽樣分布「不能」直接假設為（或近似為）常態分布？",
      opts: [
        "母體本身為常態，樣本數 n = 10",
        "母體為嚴重右偏，樣本數 n = 50",
        "母體為 U 形分布，樣本數 n = 36",
        "母體為嚴重右偏，樣本數 n = 5"
      ],
      ans: 3,
      explain: "依中央極限定理，母體並非常態時需要「大樣本（一般 n ≥ 30）」才會近似常態；小樣本（n = 5）且母體右偏時，X̄ 分布仍取決於母體。"
    }
  ];

  let quizOnlyWrong = false;
  let quizAnswers = {};
  let quizGraded = false;

  function renderQuiz() {
    const container = document.getElementById("quiz-container");
    container.innerHTML = "";
    const indices = quizOnlyWrong
      ? QUIZ_QUESTIONS.map((_, i) => i).filter((i) => quizAnswers[i] !== QUIZ_QUESTIONS[i].ans)
      : QUIZ_QUESTIONS.map((_, i) => i);

    indices.forEach((idx) => {
      const item = QUIZ_QUESTIONS[idx];
      const div = document.createElement("div");
      const userAns = quizAnswers[idx];
      const isRight = quizGraded && userAns === item.ans;
      const isWrong = quizGraded && userAns !== item.ans;
      div.className = "quiz-item" + (isRight ? " is-correct" : "") + (isWrong ? " is-wrong" : "");

      const optsHtml = item.opts.map((opt, oi) => {
        let cls = "quiz-opt";
        if (quizGraded) {
          if (oi === item.ans) cls += " opt-correct";
          else if (oi === userAns && userAns !== item.ans) cls += " opt-wrong";
        }
        return `<label class="${cls}">
          <input type="radio" name="q-${idx}" value="${oi}" ${userAns === oi ? "checked" : ""} ${quizGraded ? "disabled" : ""}>
          <span>(${String.fromCharCode(65 + oi)}) ${opt}</span>
        </label>`;
      }).join("");

      div.innerHTML = `
        <p class="quiz-q"><span class="quiz-unit-tag">${item.unit}</span>${idx + 1}. ${item.q}</p>
        <div class="quiz-options">${optsHtml}</div>
        ${quizGraded ? `<div class="quiz-explain"><strong>${isRight ? "答對了！" : "正確答案：" + String.fromCharCode(65 + item.ans) + "。"}</strong> ${item.explain}</div>` : ""}
      `;

      div.querySelectorAll(`input[name="q-${idx}"]`).forEach((radio) => {
        radio.addEventListener("change", () => {
          quizAnswers[idx] = Number(radio.value);
          const answeredCount = Object.keys(quizAnswers).length;
          document.getElementById("quiz-progress-text").textContent = `已作答 ${answeredCount} / ${QUIZ_QUESTIONS.length} 題，作答完按下「批改看詳解」。`;
        });
      });

      container.appendChild(div);
    });
  }

  function initQuiz() {
    document.getElementById("btn-quiz-submit").addEventListener("click", () => {
      quizGraded = true;
      let score = 0;
      QUIZ_QUESTIONS.forEach((q, i) => {
        if (quizAnswers[i] === q.ans) score++;
      });
      if (appState.quizBestScore === null || score > appState.quizBestScore) {
        appState.quizBestScore = score;
        saveState();
      }
      const badge = document.getElementById("quiz-score-badge");
      badge.textContent = `得分 ${score} / ${QUIZ_QUESTIONS.length}`;
      const wrongCount = QUIZ_QUESTIONS.length - score;
      const retryBtn = document.getElementById("btn-quiz-retry-wrong");
      retryBtn.style.display = wrongCount > 0 ? "inline-flex" : "none";

      const summary = document.getElementById("quiz-summary");
      summary.style.display = "flex";
      summary.innerHTML = `
        <div>
          <div style="font-size:13px;color:#CBD5E1;">本次模擬考結果</div>
          <div class="quiz-score-big">${score} / ${QUIZ_QUESTIONS.length} 題答對（${Math.round((score / QUIZ_QUESTIONS.length) * 100)}%）</div>
        </div>
        <div style="font-size:14px;color:#E2E8F0;max-width:46ch;">
          ${score === 12 ? "滿分！你已經把四份簡報的核心觀念全部掌握得很扎實了。" :
            score >= 9 ? "非常穩健！點開錯題詳解再順一次，或按「只重練錯題」加強。" :
            "不錯的暖身！建議對照詳解回去滑一下對應單元的互動模擬器，再重考一次。"}
        </div>`;

      renderQuiz();
      summary.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });

    document.getElementById("btn-quiz-retry-wrong").addEventListener("click", () => {
      quizOnlyWrong = true;
      quizGraded = false;
      QUIZ_QUESTIONS.forEach((q, i) => {
        if (quizAnswers[i] !== q.ans) delete quizAnswers[i];
      });
      document.getElementById("quiz-summary").style.display = "none";
      document.getElementById("btn-quiz-retry-wrong").style.display = "none";
      document.getElementById("quiz-progress-text").textContent = "目前為錯題重練模式，作答後再按「批改看詳解」。";
      renderQuiz();
    });

    document.getElementById("btn-quiz-reset").addEventListener("click", () => {
      quizOnlyWrong = false;
      quizGraded = false;
      quizAnswers = {};
      document.getElementById("quiz-summary").style.display = "none";
      document.getElementById("btn-quiz-retry-wrong").style.display = "none";
      document.getElementById("quiz-score-badge").textContent = "尚未批改";
      document.getElementById("quiz-progress-text").textContent = "作答完按下「批改看詳解」，答錯的題目可一鍵重練。";
      renderQuiz();
    });

    renderQuiz();
  }

  /* ---------------------------------------------------------
     Resize Handler (Debounced) for crisp HiDPI canvases
     --------------------------------------------------------- */
  let resizeTimer = null;
  function handleResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      drawHeroBell();
      drawTargets();
      drawMeasureCanvas();
      drawScatter();
      renderCiSim();
      drawHistogram("clt-parent-canvas", cltParentSamples, "#64748B",
        cltParentSamples.reduce((a, b) => a + b, 0) / Math.max(1, cltParentSamples.length));
      drawHistogram("clt-sample-canvas", cltMeans, "#B45309",
        cltParentSamples.reduce((a, b) => a + b, 0) / Math.max(1, cltParentSamples.length));
    }, 120);
  }

  /* ---------------------------------------------------------
     Bootstrapping
     --------------------------------------------------------- */
  document.addEventListener("DOMContentLoaded", () => {
    initScrollspy();
    initHeroBell();
    initSamplingLab();
    initLab1B();
    initSimpsonLab();
    initMeasureLab();
    initScatterLab();
    initCiSimLab();
    initCltLab();
    initCiCalc();
    renderTraps();
    initFlashcards();
    initQuiz();
    updateProgressBar();

    function resetAllProgress() {
      appState = { labsVisited: [], trapsChecked: [], fcKnown: [], quizBestScore: null };
      saveState();
      renderTraps();
      renderFlashcard();
    }

    const resetTop = document.getElementById("btn-reset-progress");
    const resetFooter = document.getElementById("btn-reset-progress-footer");
    if (resetTop) resetTop.addEventListener("click", resetAllProgress);
    if (resetFooter) resetFooter.addEventListener("click", resetAllProgress);

    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);
  });
})();

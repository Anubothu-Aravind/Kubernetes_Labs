(() => {
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } },
  };

  /* reusable intentional skeleton loader (min 900ms, 220ms reveal, cancellable) */
  const MIN_SKEL_MS = 900;
  const REVEAL_MS = 220;
  const activeSkels = new WeakMap();
  const SKEL_TEMPLATES = {
    workbench: '<div class="skel-wb"><div class="skel-col"><span class="skel-shimmer skel-line skel-line--mid"></span><span class="skel-shimmer skel-line"></span><span class="skel-shimmer skel-line skel-line--short"></span><span class="skel-shimmer skel-line"></span></div><div class="skel-col"><span class="skel-shimmer skel-node"></span><div class="skel-row-2"><span class="skel-shimmer skel-node"></span><span class="skel-shimmer skel-node"></span></div></div></div>',
    sim: '<div class="skel-sim"><span class="skel-shimmer skel-sim-bar"></span><div class="skel-sim-pods"><span class="skel-shimmer skel-pill"></span><span class="skel-shimmer skel-pill"></span><span class="skel-shimmer skel-pill"></span></div><span class="skel-shimmer skel-line skel-line--mid"></span></div>',
    cards: '<div class="skel-cards"><span class="skel-shimmer skel-card"></span><span class="skel-shimmer skel-card"></span><span class="skel-shimmer skel-card"></span><span class="skel-shimmer skel-card"></span></div>',
    table: '<div class="skel-table"><span class="skel-shimmer skel-table-row"></span><span class="skel-shimmer skel-table-row"></span><span class="skel-shimmer skel-table-row"></span><span class="skel-shimmer skel-table-row"></span></div>',
    fill: '<span class="skel-shimmer skel-fill"></span>',
  };

  const cancelSkeleton = (host) => {
    const cur = activeSkels.get(host);
    if (!cur) return;
    cur.cancelled = true;
    cur.ac.abort();
    clearTimeout(cur.minTimer);
    clearTimeout(cur.fadeTimer);
    activeSkels.delete(host);
    host.removeAttribute('aria-busy');
    host.classList.remove('is-skel-loading', 'is-skel-leaving');
    host.querySelector(':scope > .skel-overlay')?.remove();
  };

  const runWithSkeleton = (host, taskFn, opts = {}) => {
    if (!host) return Promise.resolve();
    cancelSkeleton(host);
    const { variant = 'table', dark = false, flush = false, minMs = MIN_SKEL_MS, busyTarget = host, onReady, onError } = opts;
    const ac = new AbortController();
    const state = { cancelled: false, ac, minTimer: 0, fadeTimer: 0 };
    activeSkels.set(host, state);

    host.classList.add('skel-host', 'is-skel-loading');
    busyTarget.setAttribute('aria-busy', 'true');

    const overlay = document.createElement('div');
    overlay.className = `skel-overlay${dark ? ' skel-overlay--dark' : ''}${flush ? ' skel-overlay--flush' : ''}`;
    overlay.setAttribute('aria-hidden', 'true');
    overlay.innerHTML = SKEL_TEMPLATES[variant] || SKEL_TEMPLATES.table;
    host.appendChild(overlay);

    const minDone = new Promise((resolve) => { state.minTimer = setTimeout(resolve, minMs); });
    const taskDone = Promise.resolve().then(() => taskFn(ac.signal));

    return Promise.allSettled([taskDone, minDone]).then(([taskRes]) => {
      if (state.cancelled || activeSkels.get(host) !== state) return;
      if (taskRes.status === 'rejected') {
        if (onError) onError(taskRes.reason);
      } else if (onReady) {
        onReady(taskRes.value);
      }
      busyTarget.removeAttribute('aria-busy');
      host.classList.add('is-skel-leaving');
      const finishFade = () => {
        if (state.cancelled || activeSkels.get(host) !== state) return;
        host.classList.remove('is-skel-loading', 'is-skel-leaving');
        overlay.remove();
        activeSkels.delete(host);
      };
      if (reduced) finishFade();
      else state.fadeTimer = setTimeout(finishFade, REVEAL_MS);
    });
  };

  /* copy buttons: icon turns into a tick for 1.4s, or shows error on failure */
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('.copy');
    if (!btn) return;
    const text = btn.dataset.copy ?? btn.closest('.well')?.querySelector('code')?.innerText ?? '';
    try {
      if (!navigator.clipboard) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(text.replace(/\n$/, ''));
      btn.classList.remove('err');
      btn.classList.add('done');
      btn.setAttribute('aria-label', 'Copied');
      setTimeout(() => { btn.classList.remove('done'); btn.setAttribute('aria-label', 'Copy to clipboard'); }, 1400);
    } catch {
      btn.classList.add('err');
      btn.setAttribute('aria-label', 'Copy failed');
      setTimeout(() => { btn.classList.remove('err'); btn.setAttribute('aria-label', 'Copy to clipboard'); }, 2000);
    }
  });


  /* shell switch: macOS / Linux (bash) or Windows (PowerShell), remembered */
  const shellButtons = [...document.querySelectorAll('.shell-switch [data-shell]')];
  const setShell = (sh) => {
    root.dataset.shell = sh;
    shellButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.shell === sh)));
    store.set('shell', sh);
  };
  shellButtons.forEach((b) => b.addEventListener('click', () => setShell(b.dataset.shell)));
  setShell(root.dataset.shell === 'ps' ? 'ps' : 'bash');

  /* sidebar folds into a menu on small screens */
  const sideDetails = document.querySelector('.side-details');
  if (sideDetails && matchMedia('(max-width: 60rem)').matches) sideDetails.open = false;

  /* tab switchers: arrow keys move, every panel shows without script */
  document.querySelectorAll('[data-switch]').forEach((sw) => {
    const tabs = [...sw.querySelectorAll('[role="tab"]')];
    const stage = sw.querySelector('.acts-stage');
    const applyPanel = (tab) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        const panel = document.getElementById(t.getAttribute('aria-controls'));
        if (panel) panel.hidden = !on;
      });
    };
    const select = (tab, focus, withSkel = false) => {
      if (withSkel && stage) {
        tabs.forEach((t) => { const on = t === tab; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
        runWithSkeleton(stage, () => Promise.resolve(), { variant: 'table', onReady: () => applyPanel(tab) });
      } else {
        applyPanel(tab);
      }
      if (focus) tab.focus();
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(t, false, true));
      t.addEventListener('keydown', (e) => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        select(tabs[(i + d + tabs.length) % tabs.length], true, true);
      });
    });
    select(tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0], false, false);
  });

  /* OS tabs on the install page */
  const osTabs = [...document.querySelectorAll('.os-tabs [data-os]')];
  if (osTabs.length) {
    const detect = () => {
      const ua = navigator.userAgent;
      if (/Windows/i.test(ua)) return 'windows';
      if (/Mac/i.test(ua)) return 'mac';
      if (/Fedora|Red Hat/i.test(ua)) return 'fedora';
      return 'ubuntu';
    };
    const select = (os, focus) => {
      root.dataset.os = os;
      osTabs.forEach((t) => { const on = t.dataset.os === os; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; if (on && focus) t.focus(); });
      store.set('os', os);
      setShell(os === 'windows' ? 'ps' : 'bash');
    };
    osTabs.forEach((t, i) => {
      t.addEventListener('click', () => select(t.dataset.os));
      t.addEventListener('keydown', (e) => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        select(osTabs[(i + d + osTabs.length) % osTabs.length].dataset.os, true);
      });
    });
    const saved = store.get('os');
    select(osTabs.some((t) => t.dataset.os === saved) ? saved : detect());
  }

  /* hero: interactive cluster console + tabs + replay */
  const session = document.querySelector('[data-session]');
  const diagram = document.querySelector('.hero-diagram');
  const replayBtn = document.querySelector('[data-replay]');
  const heroTabs = [...document.querySelectorAll('[data-hero-tab]')];
  const HERO_SCENARIOS = {
    boot: [
      { t: 'cmd', text: 'kind create cluster --config kind-3node.yaml' },
      { t: 'out', text: 'Creating cluster "klu" ...', nodeState: { cp: 'NotReady', w1: 'NotReady', w2: 'NotReady' } },
      { t: 'out', text: ' ok  Preparing nodes', nodeState: { cp: 'NotReady', w1: 'NotReady', w2: 'NotReady' } },
      { t: 'out', text: ' ok  Starting control-plane', light: 'cp', nodeState: { cp: 'Ready' } },
      { t: 'out', text: ' ok  Joining worker nodes', light: 'w1,w2', wires: true, nodeState: { w1: 'Ready', w2: 'Ready' } },
      { t: 'out', text: 'Set kubectl context to "kind-klu"' },
      { t: 'gap' },
      { t: 'cmd', text: 'kubectl get nodes' },
      { t: 'out', text: 'NAME                STATUS   ROLES' },
      { t: 'out', text: 'klu-control-plane   Ready    control-plane', light: 'cp', ready: true },
      { t: 'out', text: 'klu-worker          Ready    <none>', light: 'w1', ready: true },
      { t: 'out', text: 'klu-worker2         Ready    <none>', light: 'w2', ready: true },
    ],
    deploy: [
      { t: 'cmd', text: 'kubectl apply -f web.yaml' },
      { t: 'out', text: 'deployment.apps/web created', light: 'cp', rs: '0/3 Pending' },
      { t: 'out', text: 'replicaset.apps/web-6d8f scaled to 3', rs: '0/3 Pending', setPods: { w1: [['web-9xk2p', 'pending'], ['web-7t2vn', 'pending']], w2: [['web-4m7qr', 'pending']] } },
      { t: 'out', text: 'scheduler assigned Pods to workers -> starting containers', wires: true, rs: '0/3 Creating', setPods: { w1: [['web-9xk2p', 'creating'], ['web-7t2vn', 'creating']], w2: [['web-4m7qr', 'creating']] } },
      { t: 'gap' },
      { t: 'cmd', text: 'kubectl get pods -o wide' },
      { t: 'out', text: 'NAME         READY   STATUS    NODE' },
      { t: 'out', text: 'web-9xk2p    1/1     Running   klu-worker', podState: ['w1', 'web-9xk2p', 'ok'], rs: '1/3 Ready', ready: true },
      { t: 'out', text: 'web-4m7qr    1/1     Running   klu-worker2', podState: ['w2', 'web-4m7qr', 'ok'], rs: '2/3 Ready', ready: true },
      { t: 'out', text: 'web-7t2vn    1/1     Running   klu-worker', podState: ['w1', 'web-7t2vn', 'ok'], rs: '3/3 Ready', ready: true },
    ],
    heal: [
      { t: 'cmd', text: 'kubectl delete pod web-9xk2p' },
      { t: 'out', text: 'pod "web-9xk2p" deleted', podState: ['w1', 'web-9xk2p', 'dead'], rs: '2/3 Ready' },
      { t: 'out', text: 'ReplicaSet web-6d8f saw 2/3 -> creating web-8p4lz', light: 'cp', removePod: ['w1', 'web-9xk2p'], addPod: ['w2', 'web-8p4lz', 'pending'], rs: '2/3 Pending' },
      { t: 'out', text: 'scheduler placed web-8p4lz on klu-worker2 (example)', wires: true, podState: ['w2', 'web-8p4lz', 'creating'], rs: '2/3 Creating' },
      { t: 'gap' },
      { t: 'cmd', text: 'kubectl get pods -o wide' },
      { t: 'out', text: 'NAME         READY   STATUS    NODE' },
      { t: 'out', text: 'web-8p4lz    1/1     Running   klu-worker2', podState: ['w2', 'web-8p4lz', 'ok'], rs: '3/3 Ready', ready: true },
      { t: 'out', text: 'web-4m7qr    1/1     Running   klu-worker2', ready: true },
      { t: 'out', text: 'web-7t2vn    1/1     Running   klu-worker', ready: true },
    ],
  };

  if (session && diagram && !document.querySelector('[data-hero-island]')) {
    let runId = 0;
    const HERO_POD_SVG = '<svg class="k8s-hex" viewBox="0 0 40 40" width="18" height="18" aria-hidden="true"><polygon points="20,2 34,9 38,24 28,36 12,36 2,24 6,9" fill="currentColor"/><polygon points="20,10 29,15 29,25 20,30 11,25 11,15" fill="none" stroke="#fff" stroke-width="2"/><path d="M11 15l9 5 9-5M20 20v10" stroke="#fff" stroke-width="1.8"/></svg>';
    const w1Pods = diagram.querySelector('[data-node-pods="w1"]');
    const w2Pods = diagram.querySelector('[data-node-pods="w2"]');
    const wiresEl = diagram.querySelector('[data-node-wires]');
    const ctrlChain = diagram.querySelector('[data-ctrl-chain]');
    const rsCount = diagram.querySelector('[data-rs-count]');
    const podState = { w1: [], w2: [] };
    const defaultRoles = { cp: 'control-plane', w1: 'worker', w2: 'worker' };

    const syncPods = () => {
      const render = (list) => list.map((p) => `<span class="hero-pod is-${p.st}">${HERO_POD_SVG}<span>${p.name}</span></span>`).join('');
      if (w1Pods) w1Pods.innerHTML = render(podState.w1);
      if (w2Pods) w2Pods.innerHTML = render(podState.w2);
    };

    const setNodeRole = (id, label) => {
      const roleEl = diagram.querySelector(`[data-node-role="${id}"]`);
      const card = diagram.querySelector(`[data-node="${id}"]`);
      if (roleEl) roleEl.textContent = label;
      if (card) card.classList.toggle('is-notready', label === 'NotReady');
    };

    const light = (ids) => ids.split(',').forEach((id) => diagram.querySelector(`[data-node="${id}"]`)?.classList.add('lit'));

    const renderScenario = (key) => {
      const items = HERO_SCENARIOS[key] || HERO_SCENARIOS.boot;
      session.innerHTML = items.map((l, idx) => {
        if (l.t === 'gap') return '<span class="ln ln-gap"> </span>';
        const cls = l.t === 'cmd' ? 'ln ln-cmd' : `ln ln-out${l.ready ? ' ready' : ''}`;
        if (l.t === 'cmd') return `<span class="${cls}" data-step="${idx}"><span class="ps">$ </span><span class="typed" data-full="${l.text.replace(/"/g, '&quot;')}">${l.text}</span></span>`;
        return `<span class="${cls}" data-step="${idx}">${l.text.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</span>`;
      }).join('') + '<span class="caret" aria-hidden="true"> </span>';
    };

    const applyStepEffect = (step) => {
      if (!step) return;
      if (step.light) light(step.light);
      if (step.wires && wiresEl) wiresEl.classList.add('is-active');
      if (step.nodeState) Object.entries(step.nodeState).forEach(([k, v]) => setNodeRole(k, v));
      if (step.rs && rsCount) rsCount.textContent = step.rs;
      if (step.setPods) {
        podState.w1 = step.setPods.w1.map(([name, st]) => ({ name, st }));
        podState.w2 = step.setPods.w2.map(([name, st]) => ({ name, st }));
        syncPods();
      }
      if (step.removePod) {
        const [w, name] = step.removePod;
        podState[w] = podState[w].filter((p) => p.name !== name);
        syncPods();
      }
      if (step.addPod) {
        const [w, name, st] = step.addPod;
        if (!podState[w].some((p) => p.name === name)) podState[w].push({ name, st });
        syncPods();
      }
      if (step.podState) {
        const [w, name, st] = step.podState;
        const target = podState[w].find((p) => p.name === name);
        if (target) target.st = st;
        syncPods();
      }
    };

    const wbGrid = document.querySelector('.v2-wb-grid');
    const run = async (key = 'boot') => {
      const id = ++runId;
      const steps = HERO_SCENARIOS[key] || HERO_SCENARIOS.boot;
      const resetWorkbench = () => {
        renderScenario(key);
        if (wiresEl) wiresEl.classList.remove('is-active');
        if (ctrlChain) ctrlChain.hidden = key === 'boot';
        if (rsCount) rsCount.textContent = key === 'heal' ? '3/3 Ready' : '0/3';
        diagram.querySelectorAll('[data-node]').forEach((n) => n.classList.remove('lit', 'is-notready'));
        if (key === 'boot') {
          Object.entries(defaultRoles).forEach(([k, v]) => setNodeRole(k, v));
        } else {
          light('cp,w1,w2');
          if (wiresEl) wiresEl.classList.add('is-active');
          setNodeRole('cp', 'Ready'); setNodeRole('w1', 'Ready'); setNodeRole('w2', 'Ready');
        }
        podState.w1 = key === 'heal' ? [{ name: 'web-9xk2p', st: 'ok' }, { name: 'web-7t2vn', st: 'ok' }] : [];
        podState.w2 = key === 'heal' ? [{ name: 'web-4m7qr', st: 'ok' }] : [];
        syncPods();
      };
      if (replayBtn) replayBtn.hidden = true;
      await runWithSkeleton(wbGrid, () => Promise.resolve(), {
        variant: 'workbench',
        dark: true,
        onReady: resetWorkbench,
      });
      if (id !== runId) return;

      const lines = [...session.querySelectorAll('.ln')];
      if (reduced) {
        lines.forEach((ln) => {
          ln.classList.add('shown');
          if (ln.dataset.step != null) applyStepEffect(steps[Number(ln.dataset.step)]);
        });
        if (replayBtn) replayBtn.hidden = false;
        return;
      }
      if (replayBtn) replayBtn.hidden = true;
      session.classList.add('is-running');
      diagram.classList.add('is-running');
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      for (const ln of lines) {
        if (id !== runId) return;
        const typed = ln.querySelector('.typed');
        if (typed) {
          const full = typed.dataset.full || typed.textContent;
          typed.textContent = '';
          ln.classList.add('shown');
          for (let i = 1; i <= full.length; i++) {
            if (id !== runId) return;
            typed.textContent = full.slice(0, i);
            await wait(16);
          }
          await wait(180);
        } else {
          ln.classList.add('shown');
          await wait(ln.classList.contains('ln-gap') ? 90 : 200);
        }
        if (id !== runId) return;
        if (ln.dataset.step != null) applyStepEffect(steps[Number(ln.dataset.step)]);
      }
      if (id === runId && replayBtn) replayBtn.hidden = false;
    };

    let currentTab = 'boot';
    heroTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        currentTab = tab.dataset.heroTab;
        heroTabs.forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
        run(currentTab);
      });
    });

    if (!reduced && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) { io.disconnect(); run('boot'); }
      });
      io.observe(session);
    } else {
      run('boot');
    }
    replayBtn?.addEventListener('click', () => run(currentTab));
  }

  /* home: interactive first deployment hierarchy simulator */
  const deploySim = document.querySelector('[data-deploy-sim]');
  if (deploySim && !deploySim.hasAttribute('data-deploy-island')) {
    const applyBtn = deploySim.querySelector('[data-sim-apply]');
    const killBtn = deploySim.querySelector('[data-sim-kill]');
    const resetBtn = deploySim.querySelector('[data-sim-reset]');
    const logEl = deploySim.querySelector('[data-sim-log]');
    const podsWrap = deploySim.querySelector('[data-res-pods]');
    const setBadge = (k, text, cls) => {
      const el = deploySim.querySelector(`[data-res-badge="${k}"]`);
      const node = deploySim.querySelector(`[data-res="${k}"]`);
      if (el) el.textContent = text;
      if (node) { node.classList.remove('is-active', 'is-ready'); if (cls) node.classList.add(cls); }
    };
    const POD_SVG = '<svg class="k8s-hex" viewBox="0 0 40 40" width="36" height="36" aria-hidden="true"><polygon points="20,2 34,9 38,24 28,36 12,36 2,24 6,9" fill="currentColor"/><polygon points="20,10 29,15 29,25 20,30 11,25 11,15" fill="none" stroke="#fff" stroke-width="2"/><path d="M11 15l9 5 9-5M20 20v10" stroke="#fff" stroke-width="1.8"/></svg>';
    const setPods = (items) => {
      podsWrap.innerHTML = items.map((p) => `<div class="res-pod ${p.cls}">${POD_SVG}<div><strong>${p.name}</strong><span>${p.state}</span></div></div>`).join('');
    };
    let timerIds = [];
    const clearTimers = () => { timerIds.forEach(clearTimeout); timerIds = []; };
    const later = (fn, ms) => timerIds.push(setTimeout(fn, reduced ? 0 : ms));

    const canvasEl = deploySim.querySelector('.k8s-canvas');
    const reset = () => {
      clearTimers();
      cancelSkeleton(canvasEl);
      setBadge('deploy', 'idle', '');
      setBadge('rs', 'waiting', '');
      setBadge('svc', 'waiting', '');
      setPods([
        { name: 'web-1', state: 'idle', cls: '' },
        { name: 'web-2', state: 'idle', cls: '' },
        { name: 'web-3', state: 'idle', cls: '' },
      ]);
      logEl.textContent = 'Ready: click Apply web.yaml to create the Deployment and Service.';
      applyBtn.disabled = false;
      applyBtn.removeAttribute('aria-busy');
      applyBtn.textContent = 'Apply web.yaml';
      killBtn.disabled = true;
    };

    applyBtn.addEventListener('click', () => {
      clearTimers();
      applyBtn.disabled = true;
      applyBtn.setAttribute('aria-busy', 'true');
      applyBtn.textContent = 'Applying...';
      logEl.textContent = '1/4 Parsing web.yaml and posting Deployment/web to kube-apiserver...';
      runWithSkeleton(canvasEl, () => Promise.resolve(), {
        variant: 'sim',
        onReady: () => {
          setBadge('deploy', 'active', 'is-active');
          logEl.textContent = '2/4 Deployment created ReplicaSet/web-6d8f (desired: 3)...';
          setBadge('rs', '3/3 desired', 'is-active');
          setPods([
            { name: 'web-1', state: 'ContainerCreating', cls: 'is-creating' },
            { name: 'web-2', state: 'ContainerCreating', cls: 'is-creating' },
            { name: 'web-3', state: 'ContainerCreating', cls: 'is-creating' },
          ]);
          later(() => {
            logEl.textContent = '3/4 All 3 Pods passed readiness and are Running across worker nodes.';
            setPods([
              { name: 'web-1', state: 'Running', cls: 'is-running' },
              { name: 'web-2', state: 'Running', cls: 'is-running' },
              { name: 'web-3', state: 'Running', cls: 'is-running' },
            ]);
          }, 360);
          later(() => {
            logEl.textContent = '4/4 Service/web bound 3 endpoints on port 80. Ready for traffic.';
            setBadge('deploy', 'ready', 'is-ready');
            setBadge('rs', '3/3 ready', 'is-ready');
            setBadge('svc', '3 endpoints', 'is-ready');
            applyBtn.removeAttribute('aria-busy');
            applyBtn.textContent = 'Applied';
            killBtn.disabled = false;
          }, 760);
        },
      });
    });

    killBtn.addEventListener('click', () => {
      clearTimers();
      killBtn.disabled = true;
      logEl.textContent = 'Pod web-2 terminated. ReplicaSet noticed 2/3 and scheduled web-4...';
      setPods([
        { name: 'web-1', state: 'Running', cls: 'is-running' },
        { name: 'web-2', state: 'Terminating', cls: 'is-terminating' },
        { name: 'web-3', state: 'Running', cls: 'is-running' },
      ]);
      runWithSkeleton(canvasEl, () => Promise.resolve(), {
        variant: 'sim',
        onReady: () => {
          setPods([
            { name: 'web-1', state: 'Running', cls: 'is-running' },
            { name: 'web-4', state: 'Running (healed)', cls: 'is-running' },
            { name: 'web-3', state: 'Running', cls: 'is-running' },
          ]);
          logEl.textContent = 'Self-healed: web-4 replaced web-2 and Service/web updated its endpoints.';
          killBtn.disabled = false;
        },
      });
    });

    resetBtn.addEventListener('click', reset);
  }

  /* roadmap: scroll reveal */
  const reveals = [...document.querySelectorAll('[data-reveal]')];
  if (reveals.length && !reduced && 'IntersectionObserver' in window) {
    const ro = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('shown'); ro.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -40px 0px' });
    reveals.forEach((el) => { el.classList.add('will-reveal'); ro.observe(el); });
  }

  /* lab reading progress bar */
  const prog = document.querySelector('.read-progress span');
  if (prog) {
    const updateProg = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const pct = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      prog.style.transform = `scaleX(${pct.toFixed(4)})`;
    };
    window.addEventListener('scroll', updateProg, { passive: true });
    updateProg();
  }

  /* screenshot loading skeleton (lazy via IntersectionObserver, only while loading) & error fallback */
  const initShot = (im) => {
    const fig = im.closest('.shot');
    const link = im.closest('a');
    if (!fig || !link) return;
    const onErr = () => {
      fig.classList.remove('is-loading');
      fig.classList.add('is-error');
      if (!fig.querySelector('.shot-err')) {
        const p = document.createElement('p');
        p.className = 'shot-err';
        p.textContent = 'Screenshot could not be loaded.';
        fig.appendChild(p);
      }
    };
    if (im.complete) {
      if (im.naturalWidth === 0) onErr();
      else fig.classList.remove('is-loading');
      return;
    }
    const waitImg = (signal) => new Promise((resolve, reject) => {
      im.addEventListener('load', () => resolve(), { once: true, signal });
      im.addEventListener('error', () => reject(new Error('Image failed')), { once: true, signal });
    });
    runWithSkeleton(link, waitImg, {
      variant: 'fill',
      dark: true,
      flush: true,
      minMs: 0,
      busyTarget: fig,
      onReady: () => { fig.classList.remove('is-loading'); },
      onError: () => {
        fig.classList.remove('is-loading');
        onErr();
      },
    });
  };
  const shots = [...document.querySelectorAll('.shot img')];
  if (shots.length && 'IntersectionObserver' in window) {
    const sio = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        sio.unobserve(en.target);
        initShot(en.target);
      });
    }, { rootMargin: '120px' });
    shots.forEach((im) => sio.observe(im));
  } else {
    shots.forEach(initShot);
  }

  const box = document.querySelector('.lightbox');
  if (box) {
    const stage = document.createElement('div');
    stage.className = 'lightbox-stage';
    const img = new Image();
    stage.appendChild(img);
    const cap = box.querySelector('p');
    box.insertBefore(stage, cap);
    let opener = null;
    const close = () => {
      cancelSkeleton(stage);
      box.hidden = true;
      box.removeAttribute('aria-busy');
      stage.classList.remove('is-error');
      document.body.style.overflow = '';
      opener?.focus();
    };
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a.zoom');
      if (!a) return;
      e.preventDefault();
      opener = a;
      const caption = a.dataset.caption || '';
      const href = a.getAttribute('href');
      stage.classList.remove('is-error');
      cap.textContent = 'Loading screenshot...';
      img.alt = a.querySelector('img')?.alt || '';
      box.hidden = false;
      document.body.style.overflow = 'hidden';
      box.querySelector('.lightbox-close').focus();
      runWithSkeleton(stage, (signal) => new Promise((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image failed'));
        signal.addEventListener('abort', () => { img.onload = null; img.onerror = null; }, { once: true });
        img.src = href;
      }), {
        variant: 'fill',
        dark: true,
        flush: true,
        busyTarget: box,
        onReady: () => { cap.textContent = caption; },
        onError: () => {
          stage.classList.add('is-error');
          cap.textContent = 'Screenshot could not be loaded.';
        },
      });
    });
    box.addEventListener('click', (e) => { if (e.target === box || e.target.closest('.lightbox-close')) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !box.hidden) close(); });
  }

  /* command search and filter */
  const search = document.getElementById('cmd-search');
  if (search) {
    const cards = [...document.querySelectorAll('.cmd')];
    const groups = [...document.querySelectorAll('.cmd-group')];
    const chips = [...document.querySelectorAll('.chip')];
    const empty = document.querySelector('.empty');
    const countEl = document.getElementById('cmd-count');
    const cmdResults = document.querySelector('[data-cmd-results]');
    let cat = 'all';
    const applyNow = () => {
      const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      let shown = 0;
      cards.forEach((c) => {
        const ok = (cat === 'all' || c.dataset.cat === cat) && words.every((w) => c.dataset.text.includes(w));
        c.hidden = !ok;
        if (ok) shown++;
      });
      groups.forEach((g) => { g.hidden = !g.querySelector('.cmd:not([hidden])'); });
      empty.hidden = shown > 0;
      if (countEl) countEl.textContent = `${shown} ${shown === 1 ? 'command' : 'commands'}`;
    };
    const applyWithSkel = () => {
      if (!cmdResults) return applyNow();
      runWithSkeleton(cmdResults, () => Promise.resolve(), { variant: 'table', onReady: applyNow });
    };
    chips.forEach((ch) => ch.addEventListener('click', () => {
      cat = ch.dataset.cat;
      chips.forEach((c) => c.setAttribute('aria-pressed', String(c === ch)));
      applyWithSkel();
    }));
    search.addEventListener('input', applyWithSkel);
    document.querySelector('[data-cmd-reset]')?.addEventListener('click', () => {
      search.value = '';
      cat = 'all';
      chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.cat === 'all')));
      applyWithSkel();
      search.focus();
    });
    const q = new URLSearchParams(location.search).get('q');
    if (q) { search.value = q; applyWithSkel(); }
    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && !/input|textarea/i.test(document.activeElement.tagName)) { e.preventDefault(); search.focus(); }
    });
  }

  /* open a recipe or fix when linked to directly */
  const openHash = () => {
    const el = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (el && el.tagName === 'DETAILS') el.open = true;
  };
  openHash();
  window.addEventListener('hashchange', openHash);

  /* mark the section being read in the lab contents */
  const tocLinks = [...document.querySelectorAll('.toc-box .toc a[href^="#"]')];
  if (tocLinks.length && 'IntersectionObserver' in window) {
    const map = new Map(tocLinks.map((a) => [decodeURIComponent(a.hash.slice(1)), a]));
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        tocLinks.forEach((a) => a.classList.remove('active'));
        map.get(en.target.id)?.classList.add('active');
      });
    }, { rootMargin: '0px 0px -75% 0px' });
    map.forEach((_, id) => { const el = document.getElementById(id); if (el) obs.observe(el); });
  }

  /* interactive simulators (chapters & lessons) */
  document.querySelectorAll('[data-sim]').forEach((boxEl) => {
    const kind = boxEl.dataset.sim;
    const status = boxEl.querySelector('[data-sim-status]');
    const pods = boxEl.querySelector('[data-sim-pods]');
    const out = boxEl.querySelector('[data-sim-out]');
    let rep = 3, ver = 'v1.27', ipN = 4, traceIdx = 0, lab4Mode = 'cpu', workerDown = false;

    const POD_HEX = '<svg class="k8s-hex" viewBox="0 0 40 40" width="28" height="28" aria-hidden="true"><polygon points="20,2 34,9 38,24 28,36 12,36 2,24 6,9" fill="currentColor"/><polygon points="20,10 29,15 29,25 20,30 11,25 11,15" fill="none" stroke="#fff" stroke-width="2"/><path d="M11 15l9 5 9-5M20 20v10" stroke="#fff" stroke-width="1.8"/></svg>';
    const NODE_HEX = '<svg class="k8s-hex" viewBox="0 0 40 40" width="28" height="28" aria-hidden="true"><polygon points="20,2 34,9 38,24 28,36 12,36 2,24 6,9" fill="currentColor"/><rect x="12" y="13" width="16" height="6" rx="1.5" fill="none" stroke="#fff" stroke-width="1.8"/><rect x="12" y="22" width="16" height="6" rx="1.5" fill="none" stroke="#fff" stroke-width="1.8"/></svg>';
    const CM_HEX = '<svg class="k8s-hex" viewBox="0 0 40 40" width="28" height="28" aria-hidden="true"><polygon points="20,2 34,9 38,24 28,36 12,36 2,24 6,9" fill="currentColor"/><path d="M14 11h9l4 4v14H14z" fill="none" stroke="#fff" stroke-width="1.8"/><path d="M17 20h6M17 24h6" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></svg>';

    const renderRep = () => {
      status.textContent = `${rep} / ${rep} Ready (nginx:${ver})`;
      pods.innerHTML = Array.from({ length: rep }, (_, i) => `<span class="k8s-pod-pill is-running">${POD_HEX}<span>web-${i + 1} (${ver})</span></span>`).join('');
    };

    const traceSteps = [
      '<code>kubectl create deployment web</code> sends HTTP POST to <code>kube-apiserver</code> (returns <code>201 Created</code>).',
      '<code>kube-apiserver</code> persists the Deployment key under <code>/registry/deployments/default/web</code> in <code>etcd</code>.',
      '<code>deployment-controller</code> watches the new Deployment and creates a <code>ReplicaSet</code> with <code>ownerReferences</code>.',
      '<code>replicaset-controller</code> sees 0/2 Pods and creates 2 Pod objects with empty <code>spec.nodeName</code>.',
      '<code>default-scheduler</code> filters and scores nodes, then binds each Pod by writing <code>spec.nodeName</code>.',
      '<code>kubelet</code> on the chosen worker invokes <code>containerd</code> via CRI and reports <code>status.podIP</code>.'
    ];

    const lab4Msgs = {
      cpu: ['0/3 nodes available: 1 untolerated taint, 2 Insufficient cpu (NodeResourcesFit)', 'Fixed: lowered CPU request to 100m. Pod big is now Running on klu-worker.'],
      ssd: ['0/3 nodes available: 1 untolerated taint, 2 didn\'t match Pod\'s node affinity/selector (NodeAffinity)', 'Fixed: kubectl label node klu-worker disktype=ssd. Pod needs-ssd is Running on klu-worker.'],
      taint: ['klu-worker tainted (exam=running:NoSchedule): all 4 Pods piled onto klu-worker2 (TaintToleration)', 'Fixed: added matching toleration in spread-tol.yaml. Pods spread 2 + 2 across both workers.'],
      port: ['2/3 Running, 1 Pending: 2 node(s) didn\'t have free ports for requested pod ports (NodePorts)', 'Fixed: removed hostPort: 8080 or scaled to 2 replicas. All Pods Running.'],
      cordon: ['0/3 nodes available: 1 untolerated taint, 2 node(s) were unschedulable (NodeUnschedulable)', 'Fixed: kubectl uncordon klu-worker klu-worker2. Pod closed is Running on klu-worker.']
    };

    const simStage = boxEl.querySelector('.sim-stage') || boxEl;
    boxEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-sim-act]');
      if (!btn) return;
      const act = btn.dataset.simAct;

      const applyAction = () => {
        if (kind === 'replicas') {
          if (act === 'inc' && rep < 5) rep++;
          else if (act === 'dec' && rep > 1) rep--;
          else if (act === 'rollout') ver = 'v1.28';
          else if (act === 'rollback') ver = 'v1.27';
          renderRep();
        } else if (kind === 'service') {
          ipN += 3;
          const ipEl = boxEl.querySelector('[data-pod-ip]');
          if (ipEl) ipEl.textContent = `web-1 (10.244.1.${ipN})`;
          status.textContent = `EndpointSlice updated to 10.244.1.${ipN}`;
        } else if (kind === 'triage') {
          if (act === 'pending') { status.textContent = 'Check scheduling events'; out.innerHTML = 'Run <code>kubectl describe pod &lt;name&gt;</code> and read the <code>FailedScheduling</code> event at the bottom.'; }
          if (act === 'crash') { status.textContent = 'Check container stdout'; out.innerHTML = 'Run <code>kubectl logs &lt;name&gt; --previous</code> to read why the container exited before restarting.'; }
          if (act === 'conflict') { status.textContent = 'Stale resourceVersion'; out.innerHTML = 'Re-fetch the latest YAML with <code>kubectl get -o yaml</code> before running <code>kubectl replace</code>.'; }
        } else if (kind === 'lab1') {
          if (act === 'kill' && !workerDown) {
            status.textContent = '3 / 3 Pods Running (self-healed)';
          } else if (act === 'stop') {
            workerDown = true;
            status.textContent = 'klu-worker NotReady: Pods moved to klu-worker2';
            pods.innerHTML = `<div class="sim-node is-down" data-n="w1"><div class="sim-node-head">${NODE_HEX}<strong>klu-worker (NotReady)</strong></div><div class="pod-strip"><span class="k8s-pod-pill is-dead">${POD_HEX}<span>evicted</span></span></div></div><div class="sim-node" data-n="w2"><div class="sim-node-head">${NODE_HEX}<strong>klu-worker2 (Ready)</strong></div><div class="pod-strip"><span class="k8s-pod-pill is-running">${POD_HEX}<span>web-1</span></span><span class="k8s-pod-pill is-running">${POD_HEX}<span>web-2</span></span><span class="k8s-pod-pill is-running">${POD_HEX}<span>web-3</span></span></div></div>`;
          } else if (act === 'reset') {
            workerDown = false;
            status.textContent = '3 / 3 Pods Running';
            pods.innerHTML = `<div class="sim-node" data-n="w1"><div class="sim-node-head">${NODE_HEX}<strong>klu-worker (Ready)</strong></div><div class="pod-strip"><span class="k8s-pod-pill is-running">${POD_HEX}<span>web-1</span></span><span class="k8s-pod-pill is-running">${POD_HEX}<span>web-2</span></span></div></div><div class="sim-node" data-n="w2"><div class="sim-node-head">${NODE_HEX}<strong>klu-worker2 (Ready)</strong></div><div class="pod-strip"><span class="k8s-pod-pill is-running">${POD_HEX}<span>web-3</span></span></div></div>`;
          }
        } else if (kind === 'lab2') {
          traceIdx = act === 'reset' ? 0 : (traceIdx + 1) % traceSteps.length;
          status.textContent = `Step ${traceIdx + 1} of ${traceSteps.length}`;
          out.innerHTML = traceSteps[traceIdx];
        } else if (kind === 'lab3') {
          if (act === 'label') {
            status.textContent = 'nsInformer Add/Update → Queue → reconcile()';
            if (pods) pods.innerHTML = `<span class="k8s-pod-pill is-running">${CM_HEX}<span>welcome ConfigMap (Present)</span></span>`;
            out.innerHTML = '<code>created ConfigMap welcome in namespace team-a</code>';
          }
          if (act === 'delete') {
            status.textContent = 'cmInformer DeleteFunc → Queue → self-healed';
            if (pods) pods.innerHTML = `<span class="k8s-pod-pill is-running">${CM_HEX}<span>welcome ConfigMap (Self-Healed)</span></span>`;
            out.innerHTML = '<code>created ConfigMap welcome in namespace team-a (healed drift)</code>';
          }
          if (act === 'unlabel') {
            status.textContent = 'Label removed → Task 3 cleanup';
            if (pods) pods.innerHTML = `<span class="k8s-pod-pill is-dead">${CM_HEX}<span>welcome ConfigMap (Deleted)</span></span>`;
            out.innerHTML = '<code>deleted ConfigMap student-2601050069 in namespace team-a</code>';
          }
        } else if (kind === 'lab4') {
          if (act === 'fix') {
            status.textContent = 'Running';
            out.textContent = lab4Msgs[lab4Mode][1];
          } else {
            lab4Mode = act;
            status.textContent = 'Pending (FailedScheduling)';
            out.textContent = lab4Msgs[lab4Mode][0];
          }
        } else if (kind === 'lab5') {
          if (act === 'valid') {
            status.textContent = '201 Created → Reconciled';
            if (pods) pods.innerHTML = `<span class="k8s-pod-pill is-running">${CM_HEX}<span>Website/home (replicas: 2)</span></span>`;
            out.innerHTML = '<code>Reconciling Website {"name": "home", "namespace": "default"}</code>';
          } else if (act === 'badrep') {
            status.textContent = '422 Invalid (Rejected by API Server)';
            if (pods) pods.innerHTML = `<span class="k8s-pod-pill is-dead">${CM_HEX}<span>spec.replicas: 9 &gt; max 5</span></span>`;
            out.innerHTML = '<code>The Website "invalid-replicas" is invalid: spec.replicas: Invalid value: 9: must be &lt;= 5</code>';
          } else if (act === 'badmsg') {
            status.textContent = '422 Invalid (Rejected by API Server)';
            if (pods) pods.innerHTML = `<span class="k8s-pod-pill is-dead">${CM_HEX}<span>spec.message: "" (minLength 1)</span></span>`;
            out.innerHTML = '<code>The Website "invalid-message" is invalid: spec.message: Invalid value: "": spec.message in body should be at least 1 chars long</code>';
          }
        } else if (kind === 'yaml') {
          const yamlSnippets = {
            deploy: {
              st: 'web.yaml (Lab 1 & 2)',
              code: 'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: web\nspec:\n  replicas: 3\n  selector:\n    matchLabels:\n      app: web\n  template:\n    metadata:\n      labels:\n        app: web\n    spec:\n      containers:\n        - name: nginx\n          image: nginx:1.27\n          ports:\n            - containerPort: 80',
              why: '<strong>Why it works:</strong> <code>selector.matchLabels.app: web</code> must match <code>template.metadata.labels.app: web</code> so the ReplicaSet knows which Pods it owns.',
            },
            kind: {
              st: 'kind-3node.yaml (Lab 1 & 5)',
              code: 'kind: Cluster\napiVersion: kind.x-k8s.io/v1alpha4\nname: klu\nnodes:\n  - role: control-plane\n  - role: worker\n  - role: worker',
              why: '<strong>Why it works:</strong> <code>name: klu</code> sets the kubeconfig context (<code>kind-klu</code>), and each <code>role</code> spawns a Docker container acting as control-plane or worker.',
            },
            sched: {
              st: 'spread-tol.yaml (Lab 4)',
              code: 'spec:\n  replicas: 4\n  template:\n    spec:\n      tolerations:\n        - key: exam\n          operator: Equal\n          value: running\n          effect: NoSchedule',
              why: '<strong>Why it works:</strong> Matching <code>tolerations</code> lets <code>TaintToleration</code> allow scheduling on tainted nodes instead of leaving Pods <code>Pending</code>.',
            },
            crd: {
              st: 'website-valid.yaml (Lab 5)',
              code: 'apiVersion: web.klu.edu/v1alpha1\nkind: Website\nmetadata:\n  name: home\nspec:\n  message: "Welcome to KL University"\n  replicas: 2',
              why: '<strong>Why it works:</strong> <code>web.klu.edu/v1alpha1</code> routes to your CRD, which enforces <code>MinLength=1</code> on <code>message</code> and <code>1..5</code> on <code>replicas</code>.',
            },
          };
          const item = yamlSnippets[act];
          if (item) {
            status.textContent = item.st;
            if (pods) pods.innerHTML = `<div class="well code"><div class="well-head"><span>yaml</span></div><pre><code>${item.code.replace(/</g, '&lt;')}</code></pre></div>`;
            out.innerHTML = item.why;
          }
        }
      };

      runWithSkeleton(simStage, () => Promise.resolve(), { variant: 'sim', onReady: applyAction });
    });
  });

  /* install checklist persistence */
  const checkBoxWrap = document.querySelector('[data-install-checks]');
  const readyBanner = document.querySelector('[data-check-ready]');
  if (checkBoxWrap && readyBanner) {
    const boxes = [...checkBoxWrap.querySelectorAll('input[type="checkbox"]')];
    const sync = () => {
      const done = boxes.every((b) => b.checked);
      readyBanner.hidden = !done;
    };
    boxes.forEach((b) => {
      if (store.get(`tool_${b.dataset.tool}`) === '1') b.checked = true;
      b.addEventListener('change', () => { store.set(`tool_${b.dataset.tool}`, b.checked ? '1' : '0'); sync(); });
    });
    sync();
  }

  /* k8syaml-style interactive Kubernetes YAML configurator */
  const yamlBuilder = document.querySelector('[data-yaml-builder]');
  if (yamlBuilder) {
    const kindTabs = [...yamlBuilder.querySelectorAll('[data-yk]')];
    const codeEl = yamlBuilder.querySelector('[data-yaml-code]');
    const fileEl = yamlBuilder.querySelector('[data-yaml-filename]');
    const copyBtn = yamlBuilder.querySelector('.copy');
    const explainEl = document.querySelector('[data-yaml-explain]');
    const getVal = (k) => yamlBuilder.querySelector(`[data-yf="${k}"]`);
    let currentKind = 'Deployment';

    const WORKLOADS = new Set(['Deployment', 'StatefulSet', 'DaemonSet', 'Pod', 'Job', 'CronJob']);
    const syncVisibility = () => {
      const isW = WORKLOADS.has(currentKind);
      yamlBuilder.querySelectorAll('[data-yg="workload"]').forEach((el) => { el.hidden = !isW; });
      yamlBuilder.querySelectorAll('[data-yg="namespaced"]').forEach((el) => { el.hidden = currentKind === 'Namespace'; });
      yamlBuilder.querySelectorAll('[data-yg="replicas-only"]').forEach((el) => { el.hidden = currentKind !== 'Deployment' && currentKind !== 'StatefulSet'; });
      yamlBuilder.querySelectorAll('[data-yg="cron-only"]').forEach((el) => { el.hidden = currentKind !== 'CronJob'; });
      yamlBuilder.querySelectorAll('[data-yg="job-only"]').forEach((el) => { el.hidden = currentKind !== 'Job' && currentKind !== 'CronJob'; });
      yamlBuilder.querySelectorAll('[data-yg="service-only"]').forEach((el) => { el.hidden = currentKind !== 'Service'; });
      yamlBuilder.querySelectorAll('[data-yg="ingress-only"]').forEach((el) => { el.hidden = currentKind !== 'Ingress'; });
      yamlBuilder.querySelectorAll('[data-yg="kv-only"]').forEach((el) => { el.hidden = currentKind !== 'ConfigMap' && currentKind !== 'Secret'; });
      yamlBuilder.querySelectorAll('[data-yg="pvc-only"]').forEach((el) => { el.hidden = currentKind !== 'PersistentVolumeClaim'; });
      yamlBuilder.querySelectorAll('[data-yg="ns-only"]').forEach((el) => { el.hidden = currentKind !== 'Namespace'; });
    };

    const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    const renderYaml = () => {
      const name = getVal('name')?.value.trim() || 'web';
      const ns = getVal('namespace')?.value.trim() || 'default';
      const app = getVal('app')?.value.trim() || name;
      const replicas = Math.max(1, Number(getVal('replicas')?.value || 1));
      const image = getVal('image')?.value.trim() || 'nginx:1.27';
      const port = Math.max(1, Number(getVal('port')?.value || 80));
      const envRaw = getVal('env')?.value.trim() || '';
      const cmdRaw = getVal('cmd')?.value.trim() || '';
      const cpu = getVal('cpu')?.value || '';
      const mem = getVal('mem')?.value || '';
      const disk = getVal('disktype')?.value || '';
      const tol = Boolean(getVal('toleration')?.checked);
      const probe = Boolean(getVal('probe')?.checked);
      const vol = Boolean(getVal('vol')?.checked);
      const schedule = getVal('schedule')?.value.trim() || '*/5 * * * *';
      const backoff = Math.max(0, Number(getVal('backoff')?.value ?? 3));
      const svcType = getVal('svcType')?.value || 'ClusterIP';
      const svcPort = Math.max(1, Number(getVal('svcPort')?.value || 80));
      const ingHost = getVal('ingHost')?.value.trim() || 'app.example.com';
      const ingPath = getVal('ingPath')?.value.trim() || '/';
      const cmKey = getVal('cmKey')?.value.trim() || 'APP_ENV';
      const cmVal = getVal('cmVal')?.value.trim() || 'production';
      const pvcSize = getVal('pvcSize')?.value.trim() || '5Gi';
      const pvcMode = getVal('pvcMode')?.value || 'ReadWriteOnce';
      const nsLabel = getVal('nsLabel')?.value.trim() || 'production';

      const items = [];
      let yaml = '';

      if (WORKLOADS.has(currentKind)) {
        const api = currentKind === 'Pod' ? 'v1' : (currentKind === 'Job' || currentKind === 'CronJob') ? 'batch/v1' : 'apps/v1';
        yaml += `apiVersion: ${api}\nkind: ${currentKind}\nmetadata:\n  name: ${name}\n  namespace: ${ns}\n  labels:\n    app: ${app}\n`;
        const kindDesc = {
          Deployment: 'Manages stateless Pods via a ReplicaSet with rolling updates and rollbacks.',
          StatefulSet: 'Manages stateful Pods with sticky identities (web-0, web-1) and ordered startup.',
          DaemonSet: 'Runs one Pod copy on every matching worker node (ideal for log/metric agents).',
          Pod: 'Creates a single standalone Pod without automatic replacement if deleted.',
          Job: 'Runs Pods to completion (exit 0) for batch tasks or migrations.',
          CronJob: 'Creates Jobs on a recurring cron schedule.',
        }[currentKind];
        items.push({ title: 'apiVersion & kind', snippet: `apiVersion: ${api}\nkind: ${currentKind}`, why: kindDesc });
        items.push({ title: 'metadata (name, namespace, labels)', snippet: `metadata:\n  name: ${name}\n  namespace: ${ns}\n  labels:\n    app: ${app}`, why: 'Uniquely identifies the object in etcd and attaches labels used by Services and selectors.' });

        const pad = currentKind === 'CronJob' ? '          ' : currentKind === 'Pod' ? '  ' : '      ';
        let podSpec = `${pad}containers:\n${pad}  - name: ${name}\n${pad}    image: ${image}\n${pad}    ports:\n${pad}      - containerPort: ${port}\n`;
        if (cmdRaw) {
          const parts = cmdRaw.split(/\s+/).map((p) => `"${p}"`).join(', ');
          podSpec += `${pad}    command: [${parts}]\n`;
        }
        if (envRaw && envRaw.includes('=')) {
          const [ek, ...ev] = envRaw.split('=');
          podSpec += `${pad}    env:\n${pad}      - name: ${ek.trim()}\n${pad}        value: "${ev.join('=').trim()}"\n`;
        }
        if (cpu || mem) {
          podSpec += `${pad}    resources:\n`;
          if (cpu) podSpec += `${pad}      requests:\n${pad}        cpu: "${cpu}"\n`;
          if (mem) podSpec += `${pad}      limits:\n${pad}        memory: "${mem}"\n`;
        }
        if (probe) {
          podSpec += `${pad}    readinessProbe:\n${pad}      httpGet:\n${pad}        path: /\n${pad}        port: ${port}\n`;
        }
        if (vol) {
          podSpec += `${pad}    volumeMounts:\n${pad}      - name: cfg\n${pad}        mountPath: /etc/config\n`;
        }
        if (currentKind === 'Job' || currentKind === 'CronJob') {
          podSpec += `${pad}restartPolicy: Never\n`;
        }
        if (disk) podSpec += `${pad}nodeSelector:\n${pad}  disktype: ${disk}\n`;
        if (tol) podSpec += `${pad}tolerations:\n${pad}  - key: dedicated\n${pad}    operator: Equal\n${pad}    value: workload\n${pad}    effect: NoSchedule\n`;
        if (vol) podSpec += `${pad}volumes:\n${pad}  - name: cfg\n${pad}    configMap:\n${pad}      name: ${name}-config\n`;

        if (currentKind === 'Deployment' || currentKind === 'StatefulSet') {
          const svcLine = currentKind === 'StatefulSet' ? `  serviceName: ${name}\n` : '';
          yaml += `spec:\n  replicas: ${replicas}\n${svcLine}  selector:\n    matchLabels:\n      app: ${app}\n  template:\n    metadata:\n      labels:\n        app: ${app}\n    spec:\n${podSpec}`;
          items.push({ title: 'spec.replicas & selector.matchLabels', snippet: `replicas: ${replicas}\nselector:\n  matchLabels:\n    app: ${app}`, why: `Keeps ${replicas} Pods running. selector.matchLabels must match template.metadata.labels so the controller knows which Pods it owns.` });
        } else if (currentKind === 'DaemonSet') {
          yaml += `spec:\n  selector:\n    matchLabels:\n      app: ${app}\n  template:\n    metadata:\n      labels:\n        app: ${app}\n    spec:\n${podSpec}`;
          items.push({ title: 'selector.matchLabels', snippet: `selector:\n  matchLabels:\n    app: ${app}`, why: 'Matches the Pod template labels so the DaemonSet tracks its per-node Pods.' });
        } else if (currentKind === 'Job') {
          yaml += `spec:\n  backoffLimit: ${backoff}\n  template:\n    spec:\n${podSpec}`;
          items.push({ title: 'backoffLimit & restartPolicy', snippet: `backoffLimit: ${backoff}\nrestartPolicy: Never`, why: `Retries failed Pods up to ${backoff} times before marking the Job failed.` });
        } else if (currentKind === 'CronJob') {
          yaml += `spec:\n  schedule: "${schedule}"\n  jobTemplate:\n    spec:\n      backoffLimit: ${backoff}\n      template:\n        spec:\n${podSpec}`;
          items.push({ title: 'spec.schedule', snippet: `schedule: "${schedule}"`, why: 'Standard 5-field cron expression controlling when Kubernetes spawns each Job.' });
        } else {
          yaml += `spec:\n${podSpec}`;
        }

        items.push({ title: 'containers (image & containerPort)', snippet: `image: ${image}\ncontainerPort: ${port}`, why: `Tells kubelet which image to pull via CRI and documents port ${port}.` });
        if (cmdRaw) items.push({ title: 'container.command', snippet: `command: [${cmdRaw.split(/\s+/).map((p) => `"${p}"`).join(', ')}]`, why: 'Overrides the container image ENTRYPOINT.' });
        if (envRaw && envRaw.includes('=')) items.push({ title: 'container.env', snippet: `env:\n  - name: ${envRaw.split('=')[0].trim()}`, why: 'Injects environment variables into the container process at startup.' });
        if (cpu || mem) items.push({ title: 'resources (requests & limits)', snippet: `requests.cpu: "${cpu || 'none'}"\nlimits.memory: "${mem || 'none'}"`, why: 'Requests reserve CPU for scheduling (NodeResourcesFit); memory limits cap container RAM (OOMKilled if exceeded).' });
        if (probe) items.push({ title: 'readinessProbe', snippet: `readinessProbe:\n  httpGet:\n    path: /\n    port: ${port}`, why: 'Keeps the Pod out of Service Endpoints until HTTP GET / returns 200 OK.' });
        if (vol) items.push({ title: 'volumeMounts & volumes', snippet: `mountPath: /etc/config`, why: 'Mounts keys from a ConfigMap as files inside the container.' });
        if (disk) items.push({ title: 'nodeSelector', snippet: `nodeSelector:\n  disktype: ${disk}`, why: `Restricts scheduling to nodes carrying disktype=${disk} (NodeAffinity).` });
        if (tol) items.push({ title: 'tolerations', snippet: `tolerations:\n  - key: dedicated\n    effect: NoSchedule`, why: 'Permits scheduling onto tainted nodes (TaintToleration).' });
      } else if (currentKind === 'Service') {
        yaml = `apiVersion: v1\nkind: Service\nmetadata:\n  name: ${name}\n  namespace: ${ns}\nspec:\n  type: ${svcType}\n  selector:\n    app: ${name}\n  ports:\n    - port: ${svcPort}\n      targetPort: ${svcPort}`;
        items.push(
          { title: 'apiVersion & kind', snippet: 'apiVersion: v1\nkind: Service', why: 'Provides a stable virtual IP and DNS name in front of ephemeral Pods.' },
          { title: 'spec.type', snippet: `type: ${svcType}`, why: svcType === 'ClusterIP' ? 'Internal cluster-only IP.' : svcType === 'NodePort' ? 'Exposes a static port (30000 to 32767) on every node.' : 'Provisions an external load balancer IP.' },
          { title: 'spec.selector', snippet: `selector:\n  app: ${name}`, why: 'Routes traffic to Pods with matching labels via EndpointSlices.' },
          { title: 'spec.ports', snippet: `port: ${svcPort}\ntargetPort: ${svcPort}`, why: `Forwards Service port ${svcPort} to container port ${svcPort}.` }
        );
      } else if (currentKind === 'Ingress') {
        yaml = `apiVersion: networking.k8s.io/v1\nkind: Ingress\nmetadata:\n  name: ${name}\n  namespace: ${ns}\nspec:\n  rules:\n    - host: ${ingHost}\n      http:\n        paths:\n          - path: ${ingPath}\n            pathType: Prefix\n            backend:\n              service:\n                name: ${name}\n                port:\n                  number: 80`;
        items.push(
          { title: 'apiVersion & kind', snippet: 'apiVersion: networking.k8s.io/v1\nkind: Ingress', why: 'Defines HTTP/HTTPS routing rules handled by an Ingress Controller.' },
          { title: 'rules.host & pathType', snippet: `host: ${ingHost}\npath: ${ingPath}\npathType: Prefix`, why: 'Matches incoming HTTP Host headers and URL prefixes.' },
          { title: 'backend.service', snippet: `service:\n  name: ${name}\n  port:\n    number: 80`, why: 'Forwards matching requests to the target Kubernetes Service.' }
        );
      } else if (currentKind === 'ConfigMap' || currentKind === 'Secret') {
        const field = currentKind === 'Secret' ? 'stringData' : 'data';
        yaml = `apiVersion: v1\nkind: ${currentKind}\nmetadata:\n  name: ${name}\n  namespace: ${ns}\n${currentKind === 'Secret' ? 'type: Opaque\n' : ''}${field}:\n  ${cmKey}: "${cmVal}"`;
        items.push(
          { title: 'apiVersion & kind', snippet: `apiVersion: v1\nkind: ${currentKind}`, why: currentKind === 'Secret' ? 'Stores sensitive credentials (remember: base64 is encoding, not encryption).' : 'Stores non-sensitive configuration separately from container images.' },
          { title: field, snippet: `${field}:\n  ${cmKey}: "${cmVal}"`, why: currentKind === 'Secret' ? 'stringData lets you write plain text in YAML; Kubernetes base64-encodes it on save.' : 'Key-value pairs mounted into Pods as env vars or files.' }
        );
      } else if (currentKind === 'PersistentVolumeClaim') {
        yaml = `apiVersion: v1\nkind: PersistentVolumeClaim\nmetadata:\n  name: ${name}\n  namespace: ${ns}\nspec:\n  accessModes:\n    - ${pvcMode}\n  resources:\n    requests:\n      storage: ${pvcSize}`;
        items.push(
          { title: 'accessModes', snippet: `accessModes:\n  - ${pvcMode}`, why: 'Defines whether one node (ReadWriteOnce) or many nodes (ReadWriteMany) can mount the volume.' },
          { title: 'resources.requests.storage', snippet: `storage: ${pvcSize}`, why: 'Requests a PersistentVolume of at least this size from the StorageClass provisioner.' }
        );
      } else if (currentKind === 'Namespace') {
        yaml = `apiVersion: v1\nkind: Namespace\nmetadata:\n  name: ${name}\n  labels:\n    env: ${nsLabel}`;
        items.push(
          { title: 'kind: Namespace', snippet: 'apiVersion: v1\nkind: Namespace', why: 'Creates an isolated virtual scope for names, RBAC, and ResourceQuotas.' },
          { title: 'metadata.labels', snippet: `labels:\n  env: ${nsLabel}`, why: 'Labels namespaces so NetworkPolicies or custom controllers can select them.' }
        );
      }

      if (fileEl) fileEl.textContent = `${currentKind.toLowerCase()}.yaml`;
      if (codeEl) codeEl.textContent = yaml.trimEnd();
      if (copyBtn) copyBtn.dataset.copy = yaml.trimEnd();
      if (explainEl) {
        explainEl.innerHTML = items.map((it, idx) => `
          <div class="yaml-exp-row">
            <div class="yaml-exp-info">
              <h3><span class="yaml-exp-idx">${String(idx + 1).padStart(2, '0')}</span> ${escHtml(it.title)}</h3>
              <p class="yaml-exp-why">${escHtml(it.why)}</p>
            </div>
            <pre class="yaml-exp-snip"><code>${escHtml(it.snippet)}</code></pre>
          </div>`).join('');
      }
    };

    kindTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        currentKind = tab.dataset.yk;
        kindTabs.forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
        syncVisibility();
        renderYaml();
      });
    });
    yamlBuilder.querySelectorAll('input, select').forEach((inp) => {
      inp.addEventListener('input', renderYaml);
      inp.addEventListener('change', renderYaml);
    });
    syncVisibility();
    renderYaml();
  }

  /* Act 4 knowledge-check quizzes */
  document.querySelectorAll('[data-act4-quiz]').forEach((qBox) => {
    const ans = Number(qBox.dataset.answer);
    const status = qBox.querySelector('[data-q-status]');
    const explain = qBox.querySelector('[data-q-explain]');
    const btns = [...qBox.querySelectorAll('[data-q-opt]')];
    btns.forEach((b) => {
      b.addEventListener('click', () => {
        const picked = Number(b.dataset.qOpt);
        const ok = picked === ans;
        btns.forEach((btn) => {
          btn.classList.remove('key--primary');
          btn.setAttribute('aria-pressed', String(btn === b));
        });
        b.classList.add('key--primary');
        if (status) status.textContent = ok ? 'Correct' : 'Try again';
        if (explain) explain.hidden = !ok;
      });
    });
  });

  /* troubleshooting symptom chips */
  const troubleWrap = document.querySelector('[data-trouble-chips]');
  if (troubleWrap) {
    const tChips = [...troubleWrap.querySelectorAll('.chip')];
    const tList = document.querySelector('.trouble-list');
    const tItems = [...document.querySelectorAll('.trouble')];
    tChips.forEach((ch) => ch.addEventListener('click', () => {
      const sym = ch.dataset.sym;
      tChips.forEach((c) => c.setAttribute('aria-pressed', String(c === ch)));
      const applyFilter = () => {
        tItems.forEach((it) => { it.hidden = !(sym === 'all' || it.dataset.sym.includes(sym)); });
      };
      if (tList) runWithSkeleton(tList, () => Promise.resolve(), { variant: 'table', onReady: applyFilter });
      else applyFilter();
    }));
  }
})();

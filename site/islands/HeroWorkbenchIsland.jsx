import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  motion,
  AnimatePresence,
  K8S_EASE,
  K8S_SPRING_SNAPPY,
  K8sMotionProvider,
  AnimatedPodChip,
  CpHexIcon,
  NodeHexIcon,
} from './motionPrimitives.jsx';

const SCENARIOS = {
  boot: [
    { t: 'cmd', text: 'kind create cluster --config kind-3node.yaml' },
    { t: 'out', text: 'Creating cluster "klu" ...', nodeState: { cp: 'NotReady', w1: 'NotReady', w2: 'NotReady' } },
    { t: 'out', text: ' ok  Preparing nodes', nodeState: { cp: 'NotReady', w1: 'NotReady', w2: 'NotReady' } },
    { t: 'out', text: ' ok  Starting control-plane', light: ['cp'], nodeState: { cp: 'Ready' } },
    { t: 'out', text: ' ok  Joining worker nodes', light: ['w1', 'w2'], wires: true, nodeState: { w1: 'Ready', w2: 'Ready' } },
    { t: 'out', text: 'Set kubectl context to "kind-klu"' },
    { t: 'gap' },
    { t: 'cmd', text: 'kubectl get nodes' },
    { t: 'out', text: 'NAME                STATUS   ROLES' },
    { t: 'out', text: 'klu-control-plane   Ready    control-plane', light: ['cp'], ready: true },
    { t: 'out', text: 'klu-worker          Ready    <none>', light: ['w1'], ready: true },
    { t: 'out', text: 'klu-worker2         Ready    <none>', light: ['w2'], ready: true },
  ],
  deploy: [
    { t: 'cmd', text: 'kubectl apply -f web.yaml' },
    { t: 'out', text: 'deployment.apps/web created', light: ['cp'], rs: '0/3 Pending' },
    {
      t: 'out',
      text: 'replicaset.apps/web-6d8f scaled to 3',
      rs: '0/3 Pending',
      setPods: {
        w1: [{ name: 'web-9xk2p', st: 'pending' }, { name: 'web-7t2vn', st: 'pending' }],
        w2: [{ name: 'web-4m7qr', st: 'pending' }],
      },
    },
    { t: 'out', text: 'scheduler assigned Pods to workers -> starting containers', light: ['cp', 'w1', 'w2'], wires: true, rs: '0/3 Creating', setPods: { w1: [{ name: 'web-9xk2p', st: 'creating' }, { name: 'web-7t2vn', st: 'creating' }], w2: [{ name: 'web-4m7qr', st: 'creating' }] } },
    { t: 'gap' },
    { t: 'cmd', text: 'kubectl get pods -o wide' },
    { t: 'out', text: 'NAME         READY   STATUS    NODE' },
    { t: 'out', text: 'web-9xk2p    1/1     Running   klu-worker', ready: true, light: ['w1'], rs: '1/3 Ready', podState: ['w1', 'web-9xk2p', 'ok'] },
    { t: 'out', text: 'web-4m7qr    1/1     Running   klu-worker2', ready: true, light: ['w2'], rs: '2/3 Ready', podState: ['w2', 'web-4m7qr', 'ok'] },
    { t: 'out', text: 'web-7t2vn    1/1     Running   klu-worker', ready: true, light: ['cp', 'w1', 'w2'], rs: '3/3 Ready', podState: ['w1', 'web-7t2vn', 'ok'] },
  ],
  heal: [
    { t: 'cmd', text: 'kubectl delete pod web-9xk2p' },
    { t: 'out', text: 'pod "web-9xk2p" terminating', light: ['w1'], podState: ['w1', 'web-9xk2p', 'dead'], rs: '2/3 Degraded' },
    { t: 'out', text: 'replicaset saw 2/3 -> creating replacement', light: ['cp'], removePod: ['w1', 'web-9xk2p'], addPod: ['w2', 'web-8p4lz', 'pending'], rs: '2/3 Pending' },
    { t: 'out', text: 'scheduler bound web-8p4lz -> klu-worker2', light: ['cp', 'w2'], wires: true, podState: ['w2', 'web-8p4lz', 'creating'], rs: '2/3 Creating' },
    { t: 'gap' },
    { t: 'cmd', text: 'kubectl get pods -o wide' },
    { t: 'out', text: 'web-8p4lz   1/1   Running   klu-worker2', ready: true, light: ['w2'], podState: ['w2', 'web-8p4lz', 'ok'], rs: '3/3 Ready' },
    { t: 'out', text: 'web-7t2vn   1/1   Running   klu-worker', ready: true, light: ['w1'] },
    { t: 'out', text: 'web-4m7qr   1/1   Running   klu-worker2', ready: true, light: ['w2'] },
  ],
};

const TABS = [
  { id: 'boot', label: '01 Boot cluster' },
  { id: 'deploy', label: '02 Deploy nginx' },
  { id: 'heal', label: '03 Self-heal' },
];

export function HeroWorkbenchIsland() {
  const [tab, setTab] = useState('boot');
  const [visibleLines, setVisibleLines] = useState([]);
  const [typingIdx, setTypingIdx] = useState(-1);
  const [typedText, setTypedText] = useState('');
  const [replayVisible, setReplayVisible] = useState(false);

  const [litNodes, setLitNodes] = useState(new Set());
  const [nodeStatus, setNodeStatus] = useState({ cp: 'control-plane', w1: 'worker', w2: 'worker' });
  const [wiresActive, setWiresActive] = useState(false);
  const [rsStatus, setRsStatus] = useState('0/3');
  const [pods, setPods] = useState({ w1: [], w2: [] });

  const runRef = useRef(0);
  const hostRef = useRef(null);
  const startedRef = useRef(false);

  const applyEffect = useCallback((step) => {
    if (!step) return;
    if (step.light) setLitNodes((prev) => new Set([...prev, ...step.light]));
    if (step.wires) setWiresActive(true);
    if (step.rs) setRsStatus(step.rs);
    if (step.nodeState) {
      setNodeStatus((prev) => ({ ...prev, ...step.nodeState }));
    }
    if (step.setPods) {
      setPods({ w1: [...(step.setPods.w1 || [])], w2: [...(step.setPods.w2 || [])] });
    }
    if (step.removePod) {
      const [w, name] = step.removePod;
      setPods((prev) => ({ ...prev, [w]: prev[w].filter((p) => p.name !== name) }));
    }
    if (step.addPod) {
      const [w, name, st] = step.addPod;
      setPods((prev) => {
        if (prev[w].some((p) => p.name === name)) return prev;
        return { ...prev, [w]: [...prev[w], { name, st }] };
      });
    }
    if (step.podState) {
      const [w, name, st] = step.podState;
      setPods((prev) => ({
        ...prev,
        [w]: prev[w].map((p) => (p.name === name ? { ...p, st } : p)),
      }));
    }
  }, []);

  const runScenario = useCallback(async (key) => {
    const id = ++runRef.current;
    const steps = SCENARIOS[key] || SCENARIOS.boot;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    setReplayVisible(false);
    setVisibleLines([]);
    setTypingIdx(-1);
    setTypedText('');
    setWiresActive(key !== 'boot');
    setRsStatus(key === 'heal' ? '3/3 Ready' : '0/3');
    setLitNodes(key === 'boot' ? new Set() : new Set(['cp', 'w1', 'w2']));
    setNodeStatus(
      key === 'boot'
        ? { cp: 'control-plane', w1: 'worker', w2: 'worker' }
        : { cp: 'Ready', w1: 'Ready', w2: 'Ready' }
    );
    setPods(
      key === 'heal'
        ? { w1: [{ name: 'web-9xk2p', st: 'ok' }, { name: 'web-7t2vn', st: 'ok' }], w2: [{ name: 'web-4m7qr', st: 'ok' }] }
        : { w1: [], w2: [] }
    );

    if (reduced) {
      setVisibleLines(steps.map((_, i) => i));
      steps.forEach(applyEffect);
      setReplayVisible(true);
      return;
    }

    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    for (let i = 0; i < steps.length; i++) {
      if (runRef.current !== id) return;
      const s = steps[i];
      if (s.t === 'cmd') {
        setVisibleLines((prev) => [...prev, i]);
        setTypingIdx(i);
        for (let c = 1; c <= s.text.length; c++) {
          if (runRef.current !== id) return;
          setTypedText(s.text.slice(0, c));
          await wait(14);
        }
        setTypingIdx(-1);
        await wait(140);
      } else {
        setVisibleLines((prev) => [...prev, i]);
        await wait(s.t === 'gap' ? 80 : 180);
      }
      if (runRef.current !== id) return;
      applyEffect(s);
    }
    if (runRef.current === id) setReplayVisible(true);
  }, [applyEffect]);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || startedRef.current) return;
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          startedRef.current = true;
          runScenario('boot');
        }
      });
      io.observe(el);
      return () => {
        io.disconnect();
        runRef.current++;
      };
    }
    startedRef.current = true;
    runScenario('boot');
    return () => {
      runRef.current++;
    };
  }, [runScenario]);

  const handleTab = (next) => {
    setTab(next);
    runScenario(next);
  };

  const steps = SCENARIOS[tab] || SCENARIOS.boot;

  return (
    <K8sMotionProvider>
      <div ref={hostRef} className="graphite-inner">
        <div className="graphite-head">
          <div className="hero-tabs" role="tablist" aria-label="Cluster scenario">
            {TABS.map((t) => {
              const active = t.id === tab;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  data-hero-tab={t.id}
                  aria-selected={String(active)}
                  onClick={() => handleTab(t.id)}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
          {replayVisible && (
            <motion.button
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={K8S_SPRING_SNAPPY}
              className="replay-btn"
              type="button"
              onClick={() => runScenario(tab)}
            >
              Replay
            </motion.button>
          )}
        </div>

        <div className="v2-wb-grid">
          <pre className="hero-session" aria-live="off">
            {steps.map((s, idx) => {
              if (!visibleLines.includes(idx)) return null;
              if (s.t === 'gap') return <span key={idx} className="ln ln-gap shown"> </span>;
              if (s.t === 'cmd') {
                const text = typingIdx === idx ? typedText : s.text;
                return (
                  <span key={idx} className="ln shown">
                    <span className="ps">$ </span>
                    <span className="typed">{text}</span>
                  </span>
                );
              }
              return (
                <motion.span
                  key={idx}
                  initial={{ opacity: 0, x: -4 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.16, ease: K8S_EASE }}
                  className={`ln ln-out shown${s.ready ? ' ready' : ''}`}
                >
                  {s.text}
                </motion.span>
              );
            })}
            <span className="caret" aria-hidden="true"> </span>
          </pre>

          <div className="hero-diagram is-running" role="img" aria-label="Cluster topology: one control-plane node and two worker nodes">
            <motion.div
              layout
              className={`node-card cp${litNodes.has('cp') ? ' lit' : ''}${nodeStatus.cp === 'NotReady' ? ' is-notready' : ''}`}
              data-node="cp"
            >
              <div className="node-head">
                <span className="node-id"><CpHexIcon /><strong>klu-control-plane</strong></span>
                <span className="node-role">{nodeStatus.cp}</span>
              </div>
              <div className="node-pills">
                <span>kube-apiserver</span><span>etcd</span><span>scheduler</span><span>controllers</span>
              </div>
              {tab !== 'boot' && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="ctrl-chain"
                >
                  <span>Deployment/web</span> → <span>ReplicaSet/web-6d8f</span> <strong>{rsStatus}</strong>
                </motion.div>
              )}
            </motion.div>

            <svg className={`node-wires${wiresActive ? ' is-active' : ''}`} viewBox="0 0 280 28" aria-hidden="true">
              <path d="M140 0 V14 M140 14 H66 V28 M140 14 H214 V28" fill="none" stroke="currentColor" strokeWidth="1.5" />
            </svg>

            <div className="node-workers">
              {[
                { key: 'w1', name: 'klu-worker' },
                { key: 'w2', name: 'klu-worker2' },
              ].map((w) => (
                <motion.div
                  key={w.key}
                  layout
                  className={`node-card node${litNodes.has(w.key) ? ' lit' : ''}${nodeStatus[w.key] === 'NotReady' ? ' is-notready' : ''}`}
                  data-node={w.key}
                >
                  <div className="node-head">
                    <span className="node-id"><NodeHexIcon /><strong>{w.name}</strong></span>
                    <span className="node-role">{nodeStatus[w.key]}</span>
                  </div>
                  <div className="node-pills"><span>kubelet</span><span>pods</span></div>
                  <div className="node-pods">
                    <AnimatePresence mode="popLayout">
                      {pods[w.key].map((p) => (
                        <AnimatedPodChip key={p.name} name={p.name} status={p.st} />
                      ))}
                    </AnimatePresence>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </K8sMotionProvider>
  );
}

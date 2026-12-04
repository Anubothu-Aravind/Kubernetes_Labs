import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence, K8S_SPRING_SNAPPY, K8sMotionProvider, PodHexIcon } from './motionPrimitives.jsx';

export function DeployFlowIsland({ yamlHtml }) {
  const [phase, setPhase] = useState('idle'); // idle | applying | running | killed | healed
  const [pods, setPods] = useState([
    { name: 'web-1', state: 'idle', status: '' },
    { name: 'web-2', state: 'idle', status: '' },
    { name: 'web-3', state: 'idle', status: '' },
  ]);
  const [badges, setBadges] = useState({ deploy: 'idle', rs: 'waiting', svc: 'waiting' });
  const [log, setLog] = useState('Ready: click Apply web.yaml to create the Deployment and Service.');
  const timersRef = useRef([]);

  const clearAll = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  };

  useEffect(() => clearAll, []);

  const schedule = (fn, ms) => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    timersRef.current.push(setTimeout(fn, reduced ? 0 : ms));
  };

  const handleApply = () => {
    clearAll();
    setPhase('applying');
    setBadges({ deploy: 'active', rs: 'waiting', svc: 'waiting' });
    setLog('1/4 Parsing web.yaml and posting Deployment/web to kube-apiserver...');
    schedule(() => {
      setBadges({ deploy: 'active', rs: '3/3 desired', svc: 'waiting' });
      setPods([
        { name: 'web-1', state: 'ContainerCreating', status: 'is-creating' },
        { name: 'web-2', state: 'ContainerCreating', status: 'is-creating' },
        { name: 'web-3', state: 'ContainerCreating', status: 'is-creating' },
      ]);
      setLog('2/4 Deployment created ReplicaSet/web-6d8f (desired: 3)...');
    }, 280);
    schedule(() => {
      setPods([
        { name: 'web-1', state: 'Running', status: 'is-running' },
        { name: 'web-2', state: 'Running', status: 'is-running' },
        { name: 'web-3', state: 'Running', status: 'is-running' },
      ]);
      setLog('3/4 All 3 Pods passed readiness and are Running across worker nodes.');
    }, 680);
    schedule(() => {
      setPhase('running');
      setBadges({ deploy: 'ready', rs: '3/3 ready', svc: '3 endpoints' });
      setLog('4/4 Service/web bound 3 endpoints on port 80. Ready for traffic.');
    }, 1050);
  };

  const handleKill = () => {
    clearAll();
    setPhase('killed');
    setPods([
      { name: 'web-1', state: 'Running', status: 'is-running' },
      { name: 'web-2', state: 'Terminating', status: 'is-terminating' },
      { name: 'web-3', state: 'Running', status: 'is-running' },
    ]);
    setLog('Pod web-2 terminated. ReplicaSet noticed 2/3 and scheduled web-4...');
    schedule(() => {
      setPhase('healed');
      setPods([
        { name: 'web-1', state: 'Running', status: 'is-running' },
        { name: 'web-4', state: 'Running (healed)', status: 'is-running' },
        { name: 'web-3', state: 'Running', status: 'is-running' },
      ]);
      setLog('Self-healed: web-4 replaced web-2 and Service/web updated its endpoints.');
    }, 600);
  };

  const handleReset = () => {
    clearAll();
    setPhase('idle');
    setBadges({ deploy: 'idle', rs: 'waiting', svc: 'waiting' });
    setPods([
      { name: 'web-1', state: 'idle', status: '' },
      { name: 'web-2', state: 'idle', status: '' },
      { name: 'web-3', state: 'idle', status: '' },
    ]);
    setLog('Ready: click Apply web.yaml to create the Deployment and Service.');
  };

  const nodeCls = (val) => (val === 'ready' || val === '3/3 ready' || val === '3 endpoints' ? 'is-ready' : val !== 'idle' && val !== 'waiting' ? 'is-active' : '');

  return (
    <K8sMotionProvider>
      <div className="deploy-left">
        <div className="actions">
          <button
            className="key key--primary"
            type="button"
            disabled={phase === 'applying' || phase === 'running' || phase === 'healed'}
            aria-busy={phase === 'applying' ? 'true' : undefined}
            onClick={handleApply}
          >
            {phase === 'applying' ? 'Applying…' : phase === 'running' || phase === 'healed' ? 'Applied' : 'Apply web.yaml'}
          </button>
          <button
            className="key"
            type="button"
            disabled={phase !== 'running' && phase !== 'healed'}
            onClick={handleKill}
          >
            Kill Pod 2
          </button>
          <button className="key" type="button" onClick={handleReset}>Reset</button>
          <a className="key" href="learn/deploy.html#recipe-yaml">Full walkthrough</a>
        </div>
        <p className="deploy-log" role="status">{log}</p>
        <div dangerouslySetInnerHTML={{ __html: yamlHtml }} />
      </div>

      <div className="deploy-right k8s-canvas" aria-live="polite">
        <div className="ns-frame">
          <div className="ns-tag"><span>namespace: default</span></div>
          <div className="ctrl-row">
            <motion.div layout className={`k8s-node ${nodeCls(badges.deploy)}`}>
              <div className="k8s-lbl"><strong>Deployment</strong><span>web (3x)</span><em>{badges.deploy}</em></div>
            </motion.div>
            <svg className="k8s-arrow" viewBox="0 0 28 16" aria-hidden="true"><path d="M2 8 H22 M17 3 L23 8 L17 13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <motion.div layout className={`k8s-node ${nodeCls(badges.rs)}`}>
              <div className="k8s-lbl"><strong>ReplicaSet</strong><span>web-6d8f</span><em>{badges.rs}</em></div>
            </motion.div>
          </div>
          <div className="traffic-row">
            <div className="k8s-client"><strong>Browser</strong><span>:8080</span></div>
            <svg className="k8s-arrow" viewBox="0 0 28 16" aria-hidden="true"><path d="M2 8 H22 M17 3 L23 8 L17 13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <motion.div layout className={`k8s-node ${nodeCls(badges.svc)}`}>
              <div className="k8s-lbl"><strong>Service</strong><span>web :80</span><em>{badges.svc}</em></div>
            </motion.div>
            <svg className="k8s-branch" viewBox="0 0 36 120" aria-hidden="true"><path d="M0 60 H16 M16 20 V100 M16 20 H34 M16 60 H34 M16 100 H34" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
            <div className="res-pods">
              <AnimatePresence mode="popLayout">
                {pods.map((p) => (
                  <motion.div
                    key={p.name}
                    layout
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: p.status === 'is-terminating' ? 0.45 : 1, x: 0 }}
                    exit={{ opacity: 0, x: 8 }}
                    transition={K8S_SPRING_SNAPPY}
                    className={`res-pod ${p.status}`.trim()}
                  >
                    <PodHexIcon size={28} />
                    <div><strong>{p.name}</strong><span>{p.state}</span></div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </K8sMotionProvider>
  );
}

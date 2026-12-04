import React, { useState } from 'react';
import { motion, AnimatePresence, K8S_SPRING_SNAPPY, K8sMotionProvider, PodHexIcon } from './motionPrimitives.jsx';

const STAGES = [
  {
    id: 'kubebuilder',
    label: '1. Kubebuilder',
    status: 'Project Scaffolded (v4)',
    nodes: [
      { key: 'api', title: 'api/v1alpha1/', meta: 'website_types.go schema', st: 'is-svc' },
      { key: 'ctrl', title: 'internal/controller/', meta: 'website_controller.go loop', st: 'is-running' },
      { key: 'mgr', title: 'cmd/main.go', meta: 'Manager + Cache + Workers', st: 'is-running' },
    ],
    out: 'kubebuilder init & create api scaffold typed Go structs, controller boilerplate, and kustomize overlays.',
  },
  {
    id: 'makefile',
    label: '2. Makefile',
    status: 'Manifests Generated',
    nodes: [
      { key: 'dc', title: 'make generate', meta: 'zz_generated.deepcopy.go', st: 'is-svc' },
      { key: 'mf', title: 'make manifests', meta: 'config/crd/bases + rbac/role.yaml', st: 'is-running' },
      { key: 'inst', title: 'make install', meta: 'CRDs applied to cluster', st: 'is-running' },
    ],
    out: 'controller-gen compiles Go +kubebuilder tags into OpenAPI CRD YAML, RBAC ClusterRoles, and DeepCopy methods.',
  },
  {
    id: 'reconcile',
    label: '3. Reconcile()',
    status: 'Reconciling Website/home',
    nodes: [
      { key: 'watch', title: 'Informer Watch', meta: 'Add/Update -> Workqueue key', st: 'is-svc' },
      { key: 'loop', title: 'CreateOrUpdate()', meta: 'Idempotent actual == desired', st: 'is-running' },
    ],
    out: 'Level-triggered Reconcile(ctx, req) compares Website.Spec against cluster state and returns ctrl.Result.',
  },
  {
    id: 'crd',
    label: '4. CRD Schema',
    status: 'OpenAPI Guard Active',
    nodes: [
      { key: 'ok', title: 'Website/home (replicas: 2)', meta: '201 Created in etcd', st: 'is-running' },
      { key: 'bad', title: 'invalid-replicas (9)', meta: '422 Rejected: max 5', st: 'is-dead' },
    ],
    out: 'kube-apiserver enforces OpenAPI validation markers (MinLength=1, Range 1..5) synchronously before etcd.',
  },
  {
    id: 'rbac',
    label: '5. RBAC',
    status: 'Least-Privilege Authorized',
    nodes: [
      { key: 'sa', title: 'ServiceAccount', meta: 'Mounted JWT token identity', st: 'is-svc' },
      { key: 'cr', title: 'ClusterRoleBinding', meta: 'get/list/watch + create/update', st: 'is-running' },
    ],
    out: '+kubebuilder:rbac markers keep ClusterRole permissions aligned with Websites, Deployments, Services & ConfigMaps.',
  },
  {
    id: 'op-config',
    label: '6. ConfigMaps',
    status: 'Config Mounted & Synced',
    nodes: [
      { key: 'cm', title: 'ConfigMap/home-html', meta: 'index.html from Spec.Message', st: 'is-running' },
      { key: 'pod', title: 'nginx Deployment', meta: 'volumeMount /usr/share/nginx/html', st: 'is-running' },
    ],
    out: 'Operator reconciles a ConfigMap from Website.Spec.Message and mounts it cleanly without rebuilding container images.',
  },
  {
    id: 'capstone',
    label: '7. Capstone',
    status: 'WebApp Operator Ready',
    nodes: [
      { key: 'cr', title: 'Website/home', meta: 'Status: Available=True', st: 'is-svc' },
      { key: 'cm', title: 'ConfigMap', meta: 'ownerRef -> Website', st: 'is-running' },
      { key: 'dep', title: 'Deployment (2/2)', meta: 'ownerRef -> Website', st: 'is-running' },
      { key: 'svc', title: 'Service :80', meta: 'ownerRef -> Website', st: 'is-running' },
    ],
    out: 'Complete WebApp Operator: CRD + RBAC + Reconcile manages ConfigMap, Deployment, Service, Status & GC as one unit.',
  },
];

export function OperatorPipelineIsland({ initialStage = 'kubebuilder' }) {
  const start = STAGES.find((s) => s.id === initialStage)?.id || 'kubebuilder';
  const [stageId, setStageId] = useState(start);
  const current = STAGES.find((s) => s.id === stageId) || STAGES[0];

  return (
    <K8sMotionProvider>
      <div className="sim-box" aria-label="Interactive Kubernetes Operator pipeline (Simulated)">
        <div className="sim-head">
          <strong>Interactive Operator Simulator <span className="muted">(Simulated)</span></strong>
          <span className="sim-state">{current.status}</span>
        </div>
        <div className="sim-controls">
          {STAGES.map((st) => {
            const active = st.id === stageId;
            return (
              <button
                key={st.id}
                type="button"
                className={`key${active ? ' key--primary' : ''}`}
                aria-pressed={String(active)}
                onClick={() => setStageId(st.id)}
              >
                {st.label}
              </button>
            );
          })}
        </div>
        <div className="ns-frame">
          <div className="ns-tag"><span>controller-runtime · kubebuilder</span></div>
          <div className="pod-strip" aria-live="polite">
            <AnimatePresence mode="popLayout">
              {current.nodes.map((nd) => (
                <motion.span
                  key={`${stageId}-${nd.key}`}
                  layout
                  initial={{ opacity: 0, scale: 0.92, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9, y: -4, transition: { duration: 0.16 } }}
                  transition={K8S_SPRING_SNAPPY}
                  className={`k8s-pod-pill ${nd.st}`}
                >
                  <PodHexIcon size={20} />
                  <span><strong>{nd.title}</strong> · {nd.meta}</span>
                </motion.span>
              ))}
            </AnimatePresence>
          </div>
          <motion.p
            key={stageId}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={K8S_SPRING_SNAPPY}
            className="sim-out"
          >
            <code>{current.out}</code>
          </motion.p>
        </div>
      </div>
    </K8sMotionProvider>
  );
}

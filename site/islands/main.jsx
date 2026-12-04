import React from 'react';
import { createRoot } from 'react-dom/client';
import { HeroWorkbenchIsland } from './HeroWorkbenchIsland.jsx';
import { DeployFlowIsland } from './DeployFlowIsland.jsx';
import { OperatorPipelineIsland } from './OperatorPipelineIsland.jsx';
import { initScrollStorytelling } from './scrollStory.js';

const mountedRoots = [];

function mountIsland(selector, renderFn) {
  document.querySelectorAll(selector).forEach((el) => {
    if (el.dataset.islandMounted === '1') return;
    el.dataset.islandMounted = '1';
    const snapshot = el.dataset.yamlHtml || '';
    const stage = el.dataset.operatorStage || 'crd';
    const root = createRoot(el);
    root.render(renderFn(el, { yamlHtml: snapshot, stage }));
    mountedRoots.push(root);
  });
}

function bootIslands() {
  mountIsland('[data-hero-island]', () => <HeroWorkbenchIsland />);
  mountIsland('[data-deploy-island]', (el) => {
    const codeBox = el.querySelector('.well.code');
    const yamlHtml = codeBox ? codeBox.outerHTML : '';
    return <DeployFlowIsland yamlHtml={yamlHtml} />;
  });
  mountIsland('[data-operator-island]', (_, { stage }) => (
    <OperatorPipelineIsland initialStage={stage} />
  ));

  const teardownScroll = initScrollStorytelling();

  window.addEventListener(
    'pagehide',
    () => {
      teardownScroll?.();
      while (mountedRoots.length) {
        const r = mountedRoots.pop();
        r.unmount();
      }
    },
    { once: true }
  );
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootIslands, { once: true });
} else {
  bootIslands();
}

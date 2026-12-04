import React from 'react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';

export const K8S_EASE = [0.16, 1, 0.3, 1];
export const K8S_SPRING_SNAPPY = { duration: 0.22, ease: K8S_EASE };
export const K8S_TRANSITION_LONG = { duration: 0.42, ease: K8S_EASE };

export function K8sMotionProvider({ children }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

export function PodHexIcon({ size = 16 }) {
  return (
    <svg className="k8s-hex" viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
      <polygon points="20,2 34,9 38,24 28,36 12,36 2,24 6,9" fill="currentColor" />
      <polygon points="20,10 29,15 29,25 20,30 11,25 11,15" fill="none" stroke="#fff" strokeWidth="2" />
      <path d="M11 15l9 5 9-5M20 20v10" stroke="#fff" strokeWidth="1.8" />
    </svg>
  );
}

export function NodeHexIcon({ size = 22 }) {
  return (
    <svg className="k8s-hex" viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
      <polygon points="20,2 34,9 38,24 28,36 12,36 2,24 6,9" fill="currentColor" />
      <rect x="12" y="13" width="16" height="6" rx="1.5" fill="none" stroke="#fff" strokeWidth="1.8" />
      <rect x="12" y="22" width="16" height="6" rx="1.5" fill="none" stroke="#fff" strokeWidth="1.8" />
    </svg>
  );
}

export function CpHexIcon({ size = 22 }) {
  return (
    <svg className="k8s-hex" viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
      <polygon points="20,2 34,9 38,24 28,36 12,36 2,24 6,9" fill="currentColor" />
      <circle cx="20" cy="20" r="7" fill="none" stroke="#fff" strokeWidth="1.8" />
      <path d="M20 10v3M20 27v3M10 20h3M27 20h3" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function AnimatedPodChip({ name, status = 'ok' }) {
  const cls =
    status === 'pending'
      ? 'is-pending'
      : status === 'creating'
        ? 'is-creating'
        : status === 'dead'
          ? 'is-dead'
          : '';
  return (
    <motion.span
      layout
      initial={{ opacity: 0, scale: 0.9, y: 6 }}
      animate={{
        opacity: status === 'dead' ? 0.5 : status === 'pending' ? 0.72 : 1,
        scale: status === 'dead' ? 0.95 : 1,
        y: 0,
      }}
      exit={{ opacity: 0, scale: 0.85, y: -4, transition: { duration: 0.16, ease: K8S_EASE } }}
      transition={K8S_SPRING_SNAPPY}
      whileHover={{ y: -1 }}
      className={`hero-pod ${cls}`.trim()}
    >
      <PodHexIcon size={16} />
      {name}
    </motion.span>
  );
}

export { motion, AnimatePresence };

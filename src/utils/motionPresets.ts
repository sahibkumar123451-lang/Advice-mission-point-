import type { Variants } from 'motion/react';

export const EASE_SMOOTH = [0.16, 1, 0.3, 1] as const;

export const VIEWPORT_ONCE = {
  once: true,
  amount: 'some',
} as const;

export const sectionReveal: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.48, ease: EASE_SMOOTH },
  },
};

export const headingReveal: Variants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4, ease: EASE_SMOOTH },
  },
};

export const staggerContainer: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.06,
      delayChildren: 0.04,
    },
  },
};

export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 16, scale: 0.98 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.38, ease: EASE_SMOOTH },
  },
};

export const modalBackdrop: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.2 } },
  exit: { opacity: 0, transition: { duration: 0.16 } },
};

export const modalCard: Variants = {
  hidden: { opacity: 0, scale: 0.95, y: 14 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 0.24, ease: EASE_SMOOTH },
  },
  exit: {
    opacity: 0,
    scale: 0.96,
    y: 10,
    transition: { duration: 0.16, ease: 'easeIn' },
  },
};

export const cardHoverMotion = {
  whileHover: { y: -4 },
  transition: { duration: 0.2, ease: EASE_SMOOTH },
} as const;

export const buttonTapMotion = {
  whileHover: { y: -1.5, scale: 1.02 },
  whileTap: { scale: 0.97 },
  transition: { duration: 0.16, ease: EASE_SMOOTH },
} as const;

export const chipMotion = {
  whileHover: { y: -1, scale: 1.02 },
  whileTap: { scale: 0.95 },
  transition: { duration: 0.15, ease: EASE_SMOOTH },
} as const;

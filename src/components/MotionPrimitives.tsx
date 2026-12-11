import {AnimatePresence, motion, type HTMLMotionProps} from 'motion/react';
import type {ReactNode} from 'react';

export const OPSLY_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function PageTransition({
  routeKey,
  children,
  className = '',
}: {
  routeKey: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={routeKey}
        initial={{opacity: 0, y: 8}}
        animate={{opacity: 1, y: 0}}
        exit={{opacity: 0, y: -5}}
        transition={{duration: 0.2, ease: OPSLY_EASE}}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

export function PanelSwap({
  panelKey,
  children,
  className = '',
}: {
  panelKey: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={panelKey}
        initial={{opacity: 0, y: 6}}
        animate={{opacity: 1, y: 0}}
        exit={{opacity: 0, y: -4}}
        transition={{duration: 0.16, ease: OPSLY_EASE}}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

export function RevealSection({
  children,
  className = '',
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div
      initial={{opacity: 0, y: 12}}
      whileInView={{opacity: 1, y: 0}}
      viewport={{once: true, amount: 0.1}}
      transition={{duration: 0.28, delay, ease: OPSLY_EASE}}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerGrid({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{once: true, amount: 0.1}}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: 0.045,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerCard({
  children,
  className = '',
  ...rest
}: {
  children: ReactNode;
  className?: string;
} & Omit<HTMLMotionProps<'div'>, 'children'>) {
  return (
    <motion.div
      variants={{
        hidden: {opacity: 0, y: 10},
        visible: {
          opacity: 1,
          y: 0,
          transition: {duration: 0.24, ease: OPSLY_EASE},
        },
      }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

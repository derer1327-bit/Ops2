import {AnimatePresence, motion} from 'motion/react';
import {OPSLY_EASE} from './MotionPrimitives';

interface AppPreloaderProps {
  visible: boolean;
  label?: string;
}

export function AppPreloader({visible, label = 'Preparing workspace'}: AppPreloaderProps) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="opsly-preloader"
          role="status"
          aria-live="polite"
          aria-label="Loading OpslyDesk"
          initial={{opacity: 1}}
          exit={{opacity: 0, scale: 0.985}}
          transition={{duration: 0.28, ease: OPSLY_EASE}}
          className="fixed inset-0 z-[100] bg-[#0B1120] bg-arch-grid-dark text-white flex flex-col items-center justify-center px-6 select-none"
        >
          <motion.div
            initial={{opacity: 0, y: 8, scale: 0.96}}
            animate={{opacity: 1, y: 0, scale: 1}}
            transition={{duration: 0.24, ease: OPSLY_EASE}}
            className="flex flex-col items-center gap-5 max-w-xs w-full text-center"
          >
            <div className="relative w-14 h-14 rounded-2xl bg-white/[0.06] border border-white/[0.12] shadow-[0_20px_44px_-14px_rgba(37,99,235,0.45)] flex items-center justify-center">
              <motion.div
                animate={{opacity: [0.35, 0.75, 0.35], scale: [0.98, 1.04, 0.98]}}
                transition={{duration: 1.6, repeat: Infinity, ease: 'easeInOut'}}
                className="absolute inset-0 rounded-2xl border border-blue-500/40 pointer-events-none"
                aria-hidden="true"
              />
              <img
                src="/assets/aistudio/opslydesk-logo_4b82d315.png"
                alt="OpslyDesk logo"
                referrerPolicy="no-referrer"
                className="w-8 h-8 object-contain"
              />
            </div>

            <div className="space-y-1">
              <div className="font-display text-xl font-extrabold tracking-tight text-white">
                OpslyDesk
              </div>
              <div className="text-xs text-slate-400">{label}</div>
            </div>

            <div className="w-44 h-1 bg-white/10 rounded-xs overflow-hidden">
              <motion.div
                initial={{x: '-100%'}}
                animate={{x: '100%'}}
                transition={{
                  duration: 1.05,
                  repeat: Infinity,
                  ease: [0.4, 0, 0.2, 1],
                }}
                className="h-full w-1/2 bg-gradient-to-r from-transparent via-blue-500 to-transparent rounded-xs"
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function RouteProgressBar({active}: {active: boolean}) {
  return (
    <AnimatePresence>
      {active && (
        <motion.div
          key="route-progress"
          initial={{opacity: 0, scaleX: 0}}
          animate={{opacity: 1, scaleX: 0.85}}
          exit={{opacity: 0, scaleX: 1}}
          transition={{duration: 0.22, ease: OPSLY_EASE}}
          style={{transformOrigin: '0% 50%'}}
          className="fixed top-0 inset-x-0 h-[2px] z-[90] bg-blue-600 pointer-events-none"
          aria-hidden="true"
        />
      )}
    </AnimatePresence>
  );
}

import { motion } from 'motion/react';

export function SplashIntro() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="পথসাথী অ্যাপ লোড হচ্ছে"
      className="flex min-h-screen w-full flex-col items-center justify-center bg-gradient-to-b from-[#F0FDFA] via-[#F8FAFC] to-white px-6 text-center"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.88, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
        className="flex flex-col items-center"
      >
        <div
          className="flex h-24 w-24 items-center justify-center rounded-3xl bg-[#0F766E] text-5xl font-bold text-white shadow-lg shadow-[#0F766E]/25 sm:h-28 sm:w-28 sm:text-6xl"
          aria-hidden="true"
        >
          প
        </div>

        <h1 className="mt-5 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          পথসাথী
        </h1>
        <p className="mt-1.5 text-sm font-medium text-slate-600 sm:text-base">
          PothSathi · বাংলা সেফটি
        </p>

        {/* 1-second progress indicator */}
        <div
          className="mt-7 h-1.5 w-44 overflow-hidden rounded-full bg-[#CCFBF1]"
          aria-hidden="true"
        >
          <motion.div
            initial={{ width: '0%' }}
            animate={{ width: '100%' }}
            transition={{ duration: 0.95, ease: 'easeInOut' }}
            className="h-full rounded-full bg-[#0F766E]"
          />
        </div>
      </motion.div>
    </div>
  );
}

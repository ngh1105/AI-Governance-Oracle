'use client'

import { AnimatePresence, motion } from 'framer-motion'

export function ProposalDrawer({ open, onClose, children }: { open: boolean; onClose: () => void; children: React.ReactNode }) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 bg-black/40 z-40"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />
          <motion.aside
            initial={{ x: 480 }}
            animate={{ x: 0 }}
            exit={{ x: 480 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            className="fixed right-0 top-0 h-full w-[480px] bg-white dark:bg-gray-900 shadow-2xl p-6 overflow-y-auto z-50"
          >
            {children}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}



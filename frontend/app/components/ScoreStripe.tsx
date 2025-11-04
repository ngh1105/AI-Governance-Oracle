'use client'

import { motion } from 'framer-motion'

export function ScoreStripe({ impact, ethics, feasibility, showChips = true }: { impact: number; ethics: number; feasibility: number; showChips?: boolean }) {
  const average = Math.round((impact + ethics + feasibility) / 3)

  return (
    <div className="grid gap-3">
      <div className="rounded-lg p-4 bg-gradient-to-r from-indigo-500 to-purple-600 text-white text-center">
        <div className="text-sm font-medium opacity-90">Overall Score</div>
        <motion.div layout className="text-3xl font-bold">
          {average}/100
        </motion.div>
      </div>
      {showChips && (
        <div className="grid grid-cols-3 gap-3 text-center">
          {[
            { label: 'Impact', value: impact },
            { label: 'Ethics', value: ethics },
            { label: 'Feasibility', value: feasibility },
          ].map(({ label, value }) => (
            <div key={label} className="rounded-lg p-3 bg-gray-50 dark:bg-gray-800">
              <div className="text-xs font-medium opacity-80">{label}</div>
              <div className="text-xl font-semibold">{value}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}



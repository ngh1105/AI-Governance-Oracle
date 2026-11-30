'use client'

import { ConnectButton } from '@rainbow-me/rainbowkit'
import { useState, useEffect } from 'react'
import Image from 'next/image'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { ProposalDrawer } from './components/ProposalDrawer'
import { ScoreStripe } from './components/ScoreStripe'
import { useAccount } from 'wagmi'
import { readContract, writeContract } from '@/lib/contract'
import type { Account, Address } from 'genlayer-js/types'

interface Proposal {
  title: string
  description: string
  submitter: string
  timestamp: string
  status: string
}

interface Evaluation {
  proposal_id: string
  impact_score: number
  ethics_score: number
  feasibility_score: number
  reasoning: string
  timestamp: string
}

export default function Home() {
  const { address, isConnected } = useAccount()
  const [proposals, setProposals] = useState<string[]>([])
  const [proposalData, setProposalData] = useState<Map<string, Proposal>>(new Map())
  const [evaluations, setEvaluations] = useState<Map<string, Evaluation>>(new Map())
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [trackingProposalId, setTrackingProposalId] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'all' | 'mine'>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'evaluating' | 'evaluated'>('all')
  const [timeSort, setTimeSort] = useState<'newest' | 'oldest'>('newest')
  const [openDrawerFor, setOpenDrawerFor] = useState<string | null>(null)

  // Form state (react-hook-form + zod)
  const Schema = z.object({
    title: z.string().min(8, 'Title must be at least 8 characters'),
    description: z.string().min(40, 'Description must be at least 40 characters'),
  })
  type FormValues = z.infer<typeof Schema>
  const { register, handleSubmit, reset, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(Schema),
    defaultValues: { title: '', description: '' },
  })

  useEffect(() => {
    loadProposals()
  }, [])

  const loadProposals = async () => {
    try {
      setLoading(true)
      
      // Try to read proposal IDs
      const proposalIds = await readContract('get_proposal_ids', [])
      setProposals(proposalIds || [])

      // Load proposal details and evaluations
      const newProposalData = new Map<string, Proposal>()
      const newEvaluations = new Map<string, Evaluation>()

      // Only load details if we have proposal IDs
      if (proposalIds && Array.isArray(proposalIds) && proposalIds.length > 0) {
        for (const id of proposalIds) {
          try {
            const proposal = await readContract('get_proposal', [id])
            if (proposal) {
              newProposalData.set(id, proposal)

              const evaluation = await readContract('get_evaluation', [id])
              // Check if evaluation exists and has data (not empty dict)
              if (evaluation && Object.keys(evaluation).length > 0) {
                newEvaluations.set(id, evaluation)
              }
            }
          } catch (error) {
            console.error(`Failed to load proposal ${id}:`, error)
            // Continue loading other proposals even if one fails
          }
        }
      }

      setProposalData(newProposalData)
      setEvaluations(newEvaluations)
    } catch (error: any) {
      console.error('Failed to load proposals:', error)
      
      // Show user-friendly error message
      if (error?.message?.includes('RPC')) {
        alert('Cannot connect to GenLayer network. Please check your internet connection and try again.')
      } else if (error?.message?.includes('CONTRACT_ADDRESS')) {
        alert('Contract address is not configured. Please check environment variables.')
      }
    } finally {
      setLoading(false)
    }
  }

  // Poll evaluation for a specific proposal
  const pollEvaluation = async (proposalId: string, maxRetries: number = 30) => {
    let retries = 0
    while (retries < maxRetries) {
      try {
        const evaluation = await readContract('get_evaluation', [proposalId])
        
        // Check if evaluation exists and has data
        if (evaluation && Object.keys(evaluation).length > 0) {
          
          
          // Update evaluation state
          setEvaluations(prev => {
            const newMap = new Map(prev)
            newMap.set(proposalId, evaluation)
            return newMap
          })
          
          // Update proposal status to evaluated
          setProposalData(prev => {
            const newMap = new Map(prev)
            const proposal = newMap.get(proposalId)
            if (proposal) {
              newMap.set(proposalId, { ...proposal, status: 'evaluated' })
            }
            return newMap
          })
          
          setTrackingProposalId(null)
          return true // Evaluation found
        }
        
        // Check proposal status
        const proposal = await readContract('get_proposal', [proposalId])
        if (proposal && proposal.status === 'evaluated') {
          // Status is evaluated but no evaluation yet, continue polling
          
        }
        
        retries++
        await new Promise(resolve => setTimeout(resolve, 2000)) // Wait 2s before retry
      } catch (error) {
        console.error(`Error polling evaluation for ${proposalId}:`, error)
        retries++
        await new Promise(resolve => setTimeout(resolve, 2000))
      }
    }
    
    setTrackingProposalId(null)
    
    return false
  }

  const formatRelative = (iso: string) => {
    const now = Date.now()
    const t = new Date(iso).getTime()
    const diff = Math.max(0, Math.floor((now - t) / 1000))
    if (diff < 60) return `${diff}s ago`
    const m = Math.floor(diff / 60)
    if (m < 60) return `${m}m ago`
    const h = Math.floor(m / 60)
    if (h < 24) return `${h}h ago`
    const d = Math.floor(h / 24)
    return `${d}d ago`
  }

  const onSubmit = async (data: FormValues) => {
    if (!isConnected || !address) {
      alert('Please connect wallet')
      return
    }

    setSubmitting(true)
    try {
      // Get current proposal counter to predict proposal_id
      const totalProposals = await readContract('get_total_proposals', [])
      const proposalCounter = typeof totalProposals === 'number' ? totalProposals : parseInt(totalProposals)
      const predictedProposalId = `prop_${proposalCounter}`
      
      
      setTrackingProposalId(predictedProposalId)

      // Resolve signer and provider explicitly
      const ethereum = (typeof window !== 'undefined' ? (window as any).ethereum : undefined)
      if (!ethereum) {
        alert('No wallet provider found. Please install MetaMask or a compatible wallet.')
        setSubmitting(false)
        return
      }

      

      // Ensure we have the current selected account
      let signer = address as string
      try {
        // Try to read existing permissioned accounts first
        const existing: string[] = await ethereum.request({ method: 'eth_accounts' })
        if (Array.isArray(existing) && existing.length > 0) signer = existing[0]

        // If none, request permissions
        if (!signer) {
          const accounts: string[] = await ethereum.request({ method: 'eth_requestAccounts' })
          if (Array.isArray(accounts) && accounts.length > 0) signer = accounts[0]
        }
      } catch (_) {
        // ignore; fall back to wagmi address
      }

      if (!signer || signer === 'undefined') {
        alert('Please connect your wallet before submitting.')
        setSubmitting(false)
        return
      }



      // Call write with exactly the args the contract expects
      let txHash: `0x${string}` | null = null
        txHash = await writeContract(
          signer as Address,
          'submit_proposal',
        [data.title, data.description],
            0n,
            ethereum
          )
      if (!txHash) throw new Error('Failed to get transaction hash from write')

      // Skip explicit ACCEPTED/FINALIZED wait; proceed optimistically

      // Small delay to ensure state sync (reduced from 1000ms to 300ms for better UX)
      await new Promise(resolve => setTimeout(resolve, 300))

      // Load the new proposal immediately
      try {
        const proposal = await readContract('get_proposal', [predictedProposalId])
        if (proposal) {
          // Add to proposals list if not already there
          setProposals(prev => {
            if (!prev.includes(predictedProposalId)) {
              return [...prev, predictedProposalId]
            }
            return prev
          })
          
          // Set proposal data
          setProposalData(prev => {
            const newMap = new Map(prev)
            newMap.set(predictedProposalId, proposal)
            return newMap
          })
          
          
          
          // Check if evaluation is already available (might be fast)
          let evaluationFound = false
          try {
            const evaluation = await readContract('get_evaluation', [predictedProposalId])
            if (evaluation && Object.keys(evaluation).length > 0) {
              
              setEvaluations(prev => {
                const newMap = new Map(prev)
                newMap.set(predictedProposalId, evaluation)
                return newMap
              })
              
              // Update proposal status to evaluated
              setProposalData(prev => {
                const newMap = new Map(prev)
                const updatedProposal = newMap.get(predictedProposalId)
                if (updatedProposal) {
                  newMap.set(predictedProposalId, { ...updatedProposal, status: 'evaluated' })
                }
                return newMap
              })
              
              setTrackingProposalId(null)
              evaluationFound = true
            }
          } catch (evalError) {
            
          }
          
          // Clear form
          reset()
          setSubmitting(false)

          // Start polling for evaluation in background (only if not already evaluated)
          if (!evaluationFound) {
            pollEvaluation(predictedProposalId)
          }
        }
      } catch (error) {
        console.error(`Failed to load proposal ${predictedProposalId}:`, error)
        // Clear form even on error
        reset()
        setSubmitting(false)
        setTrackingProposalId(null)
      }
    } catch (error: any) {
      console.error('Failed to submit proposal:', error)
      alert(`Error: ${error.message || 'Failed to submit proposal'}`)
      setTrackingProposalId(null)
      setSubmitting(false)
    }
  }

  const getScoreColor = (score: number) => {
    if (score >= 80) return 'text-green-600 dark:text-green-400'
    if (score >= 60) return 'text-yellow-600 dark:text-yellow-400'
    return 'text-red-600 dark:text-red-400'
  }

  const getScoreBg = (score: number) => {
    if (score >= 80) return 'bg-green-100 dark:bg-green-900/30'
    if (score >= 60) return 'bg-yellow-100 dark:bg-yellow-900/30'
    return 'bg-red-100 dark:bg-red-900/30'
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800">
      <div className="container mx-auto px-4 py-8 max-w-6xl">
        {/* Header */}
        <header className="mb-8">
          <div className="flex justify-between items-center mb-4">
            <div className="flex items-center gap-4">
              <Image src="/logo.png" alt="AI Governance Oracle" width={56} height={56} priority className="rounded object-contain self-center" />
            <div>
                <h1 className="text-4xl font-bold text-gray-900 dark:text-white leading-tight mb-1">
                  AI Governance Oracle
              </h1>
                <p className="text-muted">
                Decentralized AI-powered proposal evaluation on GenLayer
              </p>
              </div>
            </div>
            <ConnectButton />
          </div>
        </header>

        {/* Main Content */}
        {loading ? (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto"></div>
            <p className="mt-4 text-gray-600 dark:text-gray-400">Loading proposals...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left Column - Submit Proposal */}
            <div className="lg:col-span-1">
              <div className="bg-card rounded-lg shadow-lg p-6 sticky top-4">
                <h2 className="text-2xl font-bold mb-4 text-gray-900 dark:text-white">
                  Submit Proposal
                </h2>
                {isConnected ? (
                  <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                    <div>
                      <label htmlFor="title" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        Proposal Title
                      </label>
                      <input
                        id="title"
                        type="text"
                        {...register('title')}
                        placeholder="Enter proposal title..."
                        className="w-full px-4 py-2 border border-card rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent bg-transparent text-[var(--fg)]"
                        required
                      />
                      {errors.title && (
                        <p className="mt-1 text-xs text-red-600">{errors.title.message}</p>
                      )}
                    </div>
                    <div>
                      <label htmlFor="description" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        Description
                      </label>
                      <textarea
                        id="description"
                        {...register('description')}
                        placeholder="Describe your proposal..."
                        rows={6}
                        className="w-full px-4 py-2 border border-card rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent bg-transparent text-[var(--fg)] resize-none"
                        required
                      />
                      {errors.description && (
                        <p className="mt-1 text-xs text-red-600">{errors.description.message}</p>
                      )}
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium"
                    >
                      {submitting ? 'Submitting & Evaluating...' : 'Submit Proposal'}
                    </button>
                    <p className="text-xs text-muted">
                      Proposal will be automatically evaluated by AI validators
                    </p>
                  </form>
                ) : (
                  <div className="text-center py-8">
                    <p className="text-muted mb-4">
                      Connect your wallet to submit a proposal
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column - Proposals List */}
            <div className="lg:col-span-2">
              <div className="bg-card rounded-lg shadow-lg p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setActiveTab('all')}
                      className={`px-3 py-1 rounded-md text-sm font-medium ${
                        activeTab === 'all' ? 'bg-indigo-600 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
                      }`}
                    >
                      All
                    </button>
                    <button
                      onClick={() => setActiveTab('mine')}
                      className={`px-3 py-1 rounded-md text-sm font-medium ${
                        activeTab === 'mine' ? 'bg-indigo-600 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
                      }`}
                    >
                      Mine
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as any)}
                      className="px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm"
                    >
                      <option value="all">All status</option>
                      <option value="evaluating">Evaluating</option>
                      <option value="evaluated">Evaluated</option>
                    </select>
                    <select
                      value={timeSort}
                      onChange={(e) => setTimeSort(e.target.value as any)}
                      className="px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm"
                    >
                      <option value="newest">Newest</option>
                      <option value="oldest">Oldest</option>
                    </select>
                  <button
                    onClick={loadProposals}
                      className="px-3 py-1 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors text-sm"
                  >
                    Refresh
                  </button>
                  </div>
                </div>
                <div className="space-y-4">
                  {proposals.length === 0 ? (
                    <div className="text-center py-12">
                      <p className="text-muted text-lg">
                        No proposals yet. Be the first to submit one!
                      </p>
                    </div>
                  ) : (
                    [...proposals]
                      .filter((proposalId) => {
                        const p = proposalData.get(proposalId)
                        if (!p) return false
                        if (activeTab === 'mine' && p.submitter.toLowerCase() !== String(address || '').toLowerCase()) return false
                        if (statusFilter !== 'all' && p.status !== statusFilter) return false
                        return true
                      })
                      .sort((a, b) => {
                        const ta = new Date(proposalData.get(a)?.timestamp || 0).getTime()
                        const tb = new Date(proposalData.get(b)?.timestamp || 0).getTime()
                        return timeSort === 'newest' ? tb - ta : ta - tb
                      })
                      .map((proposalId) => {
                      const proposal = proposalData.get(proposalId)
                      const evaluation = evaluations.get(proposalId)

                      if (!proposal) return null

                      const statusColors = {
                        evaluating: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
                        evaluated: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
                      }

                      const averageScore = evaluation
                        ? Math.round((evaluation.impact_score + evaluation.ethics_score + evaluation.feasibility_score) / 3)
                        : null

                      return (
                        <div
                          key={proposalId}
                          className="border border-card rounded-lg p-6 hover:shadow-md transition-shadow cursor-pointer bg-card"
                          onClick={() => setOpenDrawerFor(proposalId)}
                        >
                          <div className="flex justify-between items-start mb-4">
                            <div className="flex-1">
                              <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
                                {proposal.title}
                              </h3>
                              <p className="text-muted text-sm mb-3 line-clamp-2">
                                {proposal.description}
                              </p>
                              <div className="flex items-center gap-4 text-xs text-muted">
                                <span
                                  className={`px-2 py-1 rounded-full font-medium ${
                                    statusColors[proposal.status as keyof typeof statusColors] ||
                                    'bg-gray-100 text-gray-800'
                                  }`}
                                >
                                  {proposal.status === 'evaluating' ? '⏳ Evaluating...' : '✅ Evaluated'}
                                </span>
                                <span>{formatRelative(proposal.timestamp)}</span>
                              </div>
                            </div>
                          </div>

                          {(proposal.status === 'evaluating' || trackingProposalId === proposalId) && (
                            <div className="mt-4 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                              <div className="flex items-center gap-2">
                                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
                                <span className="text-blue-800 dark:text-blue-300 text-sm">
                                  {trackingProposalId === proposalId 
                                    ? 'AI validators are evaluating this proposal... (tracking)'
                                    : 'AI validators are evaluating this proposal...'}
                                </span>
                              </div>
                            </div>
                          )}

                          {evaluation && proposal.status === 'evaluated' && (
                            <div className="mt-4 space-y-4">
                              <ScoreStripe impact={evaluation.impact_score} ethics={evaluation.ethics_score} feasibility={evaluation.feasibility_score} showChips={false} />

                              {/* Individual Scores */}
                              <div className="grid grid-cols-3 gap-3">
                                <div className={`${getScoreBg(evaluation.impact_score)} rounded-lg p-3`}>
                                  <div className="text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                                    Impact
                                  </div>
                                  <div className={`text-xl font-bold ${getScoreColor(evaluation.impact_score)}`}>
                                    {evaluation.impact_score}
                                  </div>
                                </div>

                                <div className={`${getScoreBg(evaluation.ethics_score)} rounded-lg p-3`}>
                                  <div className="text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                                    Ethics
                                  </div>
                                  <div className={`text-xl font-bold ${getScoreColor(evaluation.ethics_score)}`}>
                                    {evaluation.ethics_score}
                                  </div>
                                </div>

                                <div className={`${getScoreBg(evaluation.feasibility_score)} rounded-lg p-3`}>
                                  <div className="text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                                    Feasibility
                                  </div>
                                  <div className={`text-xl font-bold ${getScoreColor(evaluation.feasibility_score)}`}>
                                    {evaluation.feasibility_score}
                                  </div>
                                </div>
                              </div>

                              {/* Reasoning */}
                              {evaluation.reasoning && (
                                <details className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4 border border-gray-200 dark:border-gray-700">
                                  <summary className="text-sm font-semibold text-gray-700 dark:text-gray-300 cursor-pointer">
                                    AI Reasoning (Click to expand)
                                  </summary>
                                  <p className="mt-2 text-gray-600 dark:text-gray-400 text-sm leading-relaxed whitespace-pre-wrap">
                                    {evaluation.reasoning}
                                  </p>
                                </details>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      <ProposalDrawer open={!!openDrawerFor} onClose={() => setOpenDrawerFor(null)}>
        {openDrawerFor && (() => {
          const p = proposalData.get(openDrawerFor)
          const e = evaluations.get(openDrawerFor)
          if (!p) return <div className="text-sm text-gray-500">No data</div>
          return (
            <div className="space-y-4">
              <h3 className="text-xl font-semibold text-gray-900 dark:text-white">{p.title}</h3>
              <div className="text-sm text-muted whitespace-pre-wrap">{p.description}</div>
              <div className="text-xs text-muted">
                <div>Submitter: {p.submitter}</div>
                <div>Submitted: {new Date(p.timestamp).toLocaleString()} ({formatRelative(p.timestamp)})</div>
                <div>Status: {p.status}</div>
              </div>
              {e && (
                <div>
                  <ScoreStripe impact={e.impact_score} ethics={e.ethics_score} feasibility={e.feasibility_score} />
                  {e.reasoning && (
                    <div className="mt-4">
                      <div className="text-sm font-semibold mb-1 text-gray-700 dark:text-gray-200">AI Reasoning</div>
                      <p className="text-sm text-gray-600 dark:text-gray-400 whitespace-pre-wrap">{e.reasoning}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })()}
      </ProposalDrawer>
    </main>
  )
}

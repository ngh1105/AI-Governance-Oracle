'use client'

import '@rainbow-me/rainbowkit/styles.css'
import { getDefaultConfig, RainbowKitProvider } from '@rainbow-me/rainbowkit'
import { WagmiProvider, useAccount, useSwitchChain } from 'wagmi'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useEffect } from 'react'
import { studionet } from 'genlayer-js/chains'

// Default RPC URL for Studio network
const defaultRpcUrl = 'https://studio.genlayer.com/api'

// Use studionet from genlayer-js/chains and override RPC URL if needed
const rpcUrl = process.env.NEXT_PUBLIC_GENLAYER_RPC_URL || defaultRpcUrl
const genlayerStudionet = {
  ...studionet,
  rpcUrls: {
    default: {
      http: [rpcUrl],
    },
  },
}

// Get WalletConnect project ID
// Note: WalletConnect requires a valid project ID from https://cloud.walletconnect.com
// If not provided, errors will be logged but won't break the app (MetaMask still works)
const walletConnectProjectId = process.env.NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID

// Debug: Log project ID status
if (typeof window !== 'undefined') {
  // debug logs removed
}

// Determine which project ID to use
const finalProjectId = (walletConnectProjectId && 
                        walletConnectProjectId !== 'your-project-id' && 
                        walletConnectProjectId !== '00000000000000000000000000000000000000000000' &&
                        walletConnectProjectId.trim() !== '')
  ? walletConnectProjectId.trim()
  : '00000000000000000000000000000000000000000000' // Fallback dummy ID

if (typeof window !== 'undefined') {
  
  // Suppress non-critical errors (WalletConnect, Coinbase Analytics, etc.)
  const originalError = console.error
  console.error = (...args: any[]) => {
    const errorMessage = args[0]?.toString() || ''
    const errorStack = args[1]?.stack?.toString() || ''
    const fullError = errorMessage + errorStack
    
    // Filter out non-critical errors that don't affect app functionality
    if (
      // WalletConnect/Web3Modal errors (when using dummy ID or network issues)
      errorMessage.includes('WalletConnect') ||
      errorMessage.includes('Web3Modal') ||
      errorMessage.includes('Reown Config') ||
      (errorMessage.includes('Failed to fetch') && (
        errorMessage.includes('walletconnect') ||
        errorMessage.includes('pulse.walletconnect')
      )) ||
      
      // Coinbase Analytics errors (blocked by ad blockers or privacy extensions)
      errorMessage.includes('Analytics SDK') ||
      errorMessage.includes('Coinbase') ||
      fullError.includes('cca-lite.coinbase.com') ||
      fullError.includes('ERR_BLOCKED_BY_CLIENT') ||
      
      // HTTP errors from analytics/telemetry (403, 400)
      (errorMessage.includes('403') && (
        errorMessage.includes('web3modal') ||
        errorMessage.includes('walletconnect')
      )) ||
      (errorMessage.includes('400') && (
        errorMessage.includes('pulse.walletconnect')
      ))
    ) {
      // Silently ignore non-critical analytics/telemetry errors
      // These don't affect core functionality (wallet connection, contract calls)
      return
    }
    originalError.apply(console, args)
  }
}

const config = getDefaultConfig({
  appName: 'AI Governance Oracle',
  projectId: finalProjectId,
  chains: [genlayerStudionet],
  ssr: true,
})

const queryClient = new QueryClient()

// Component to auto-switch to Studio network when wallet connects
function AutoSwitchChain() {
  const { isConnected, chainId } = useAccount()
  const { switchChain } = useSwitchChain()

  useEffect(() => {
    if (isConnected && chainId !== genlayerStudionet.id && typeof window !== 'undefined' && window.ethereum) {
      const addAndSwitchNetwork = async () => {
        try {
          // Try to switch first
          await switchChain({ chainId: genlayerStudionet.id })
        } catch (error: any) {
          // If switch fails (network not added), add it first
          // Error code 4902 means chain not added to wallet
          if (error?.code === 4902 || error?.message?.includes('network') || error?.message?.includes('chain')) {
            try {
              const chainIdHex = `0x${genlayerStudionet.id.toString(16)}`
              const ethereum = window.ethereum as any
              
              // Add network to wallet
              await ethereum.request({
                method: 'wallet_addEthereumChain',
                params: [{
                  chainId: chainIdHex,
                  chainName: genlayerStudionet.name,
                  nativeCurrency: genlayerStudionet.nativeCurrency,
                  rpcUrls: genlayerStudionet.rpcUrls.default.http,
                  blockExplorerUrls: genlayerStudionet.blockExplorers?.default?.url 
                    ? [genlayerStudionet.blockExplorers.default.url] 
                    : [],
                }],
              })
              
              // After adding, switch to it
              await ethereum.request({
                method: 'wallet_switchEthereumChain',
                params: [{ chainId: chainIdHex }],
              })
            } catch (addError) {
              console.error('Failed to add/switch network:', addError)
            }
          } else {
            console.error('Failed to switch network:', error)
          }
        }
      }
      addAndSwitchNetwork()
    }
  }, [isConnected, chainId, switchChain])

  return null
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider initialChain={genlayerStudionet}>
          <AutoSwitchChain />
          {children}
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  )
}



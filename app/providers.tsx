'use client'

import '@rainbow-me/rainbowkit/styles.css'
import { getDefaultConfig, RainbowKitProvider } from '@rainbow-me/rainbowkit'
import { WagmiProvider, useAccount, useSwitchChain } from 'wagmi'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useEffect } from 'react'
import { studionet } from 'genlayer-js/chains'

const defaultRpcUrl = process.env.NEXT_PUBLIC_GENLAYER_RPC_URL || 'https://studio.genlayer.com/api'

const chain = {
  ...studionet,
  rpcUrls: { default: { http: [defaultRpcUrl] } },
}

const projectId = (process.env.NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID || '00000000000000000000000000000000000000000000').trim()

const wagmiConfig = getDefaultConfig({
  appName: 'AI Governance Oracle',
  projectId,
  chains: [chain],
  ssr: true,
})

const queryClient = new QueryClient()

function AutoSwitchChain() {
  const { isConnected, chainId } = useAccount()
  const { switchChain } = useSwitchChain()

  useEffect(() => {
    if (!isConnected) return
    if (chainId === chain.id) return
    if (typeof window === 'undefined' || !window.ethereum) return

    const addAndSwitch = async () => {
      try {
        await switchChain({ chainId: chain.id })
      } catch (e: any) {
        try {
          const chainIdHex = `0x${chain.id.toString(16)}`
          await (window as any).ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [{
              chainId: chainIdHex,
              chainName: chain.name,
              nativeCurrency: chain.nativeCurrency,
              rpcUrls: chain.rpcUrls.default.http,
              blockExplorerUrls: chain.blockExplorers?.default?.url ? [chain.blockExplorers.default.url] : [],
            }],
          })
          await (window as any).ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: chainIdHex }] })
        } catch {}
      }
    }
    addAndSwitch()
  }, [isConnected, chainId, switchChain])

  return null
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider initialChain={chain}>
          <AutoSwitchChain />
          {children}
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  )
}



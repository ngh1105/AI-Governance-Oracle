import { createClient } from 'genlayer-js'
import { studionet } from 'genlayer-js/chains'
import type { GenLayerClient } from 'genlayer-js/types'

/**
 * Initialize and return GenLayer client instance
 * Supports wallet provider for write operations
 * For read operations, uses public RPC URL directly
 */
export function getGenLayerClient(provider?: any): GenLayerClient<any> {
  // Default RPC URL for Studio network
  const defaultRpcUrl = 'https://studio.genlayer.com/api'
  const rpcUrl = process.env.NEXT_PUBLIC_GENLAYER_RPC_URL || defaultRpcUrl

  const chainConfig = {
    ...studionet,
    rpcUrls: { default: { http: [rpcUrl] } },
  }

  // For read operations, provider is optional (uses public RPC)
  // For write operations, provider is required (wallet)
  // If no provider is provided, use window.ethereum if available, otherwise undefined
  const walletProvider = provider || (typeof window !== 'undefined' ? window.ethereum : undefined)

  try {
    const clientConfig: any = {
      chain: chainConfig,
    }

    // Only add provider if it exists (for write operations)
    // For read operations, genlayer-js should use the RPC URL from chainConfig
    if (walletProvider) {
      clientConfig.provider = walletProvider
    }

    return createClient(clientConfig)
  } catch (error) {
    console.error('Failed to create GenLayer client:', error)
    throw error
  }
}

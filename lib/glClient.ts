import { createClient } from 'genlayer-js'
import { studionet } from 'genlayer-js/chains'
import type { EIP1193Provider } from 'viem'

const resolveEndpoint = () => process.env.NEXT_PUBLIC_GENLAYER_API_URL || 'https://studio.genlayer.com/api'

// Singleton GenLayer client for consistency across reads/writes
// Cache client instances to avoid recreating them
let cachedClient: ReturnType<typeof createClient> | null = null
let cachedProvider: EIP1193Provider | undefined = undefined
let cachedAddress: `0x${string}` | undefined = undefined

export function getClient() {
  // Return cached client if available and no provider/address change
  if (cachedClient && !cachedProvider && !cachedAddress) {
    return cachedClient
  }
  
  // Create new client only if needed
  if (!cachedClient) {
    cachedClient = createClient({ chain: studionet, endpoint: resolveEndpoint() })
  }
  
  return cachedClient
}

export function attachSigner(provider?: EIP1193Provider, address?: `0x${string}`) {
  // Only recreate client if provider or address changed
  if (cachedProvider === provider && cachedAddress === address && cachedClient) {
    return // No change, reuse existing client
  }
  
  // Update cache
  cachedProvider = provider
  cachedAddress = address
  
  // According to GenLayerJS docs:
  // - For MetaMask/external wallets: pass just the address string as 'account'
  // - The SDK will automatically use window.ethereum if available
  // - For direct signing with private key: pass account object from createAccount()
  // 
  // Since we're using MetaMask (provider), we pass address as string
  // The provider is handled automatically by the SDK via window.ethereum
  cachedClient = createClient({
    chain: studionet,
    endpoint: resolveEndpoint(),
    account: address, // String address for MetaMask signing (per GenLayerJS docs)
  })
}

// Clear cache (useful for testing or when provider changes)
export function clearClientCache() {
  cachedClient = null
  cachedProvider = undefined
  cachedAddress = undefined
}



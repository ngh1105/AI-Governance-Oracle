import { getGenLayerClient } from './genlayer'
import { getClient, attachSigner } from './glClient'
import type { Address, Account } from 'genlayer-js/types'
import type { CalldataEncodable } from 'genlayer-js/types'

/**
 * Contract address from environment
 * Default to deployed contract address if env var is not set
 */
// Hardcoded contract address (fallback if env var not loaded)
const DEPLOYED_CONTRACT_ADDRESS = '0x52a1B4f42f4b749BaFDBAcD8874805fd365b4f4F' as Address

export function getContractAddress(): Address {
  // In Next.js, client-side env vars must be prefixed with NEXT_PUBLIC_
  // They are embedded at build time, so we need to rebuild after changing .env.local
  
  // Try to get from env var first
  const envAddress = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS
  
  // Debug logging removed
  
  // Use env var if it exists and is valid, otherwise use hardcoded default
  let address: string = DEPLOYED_CONTRACT_ADDRESS
  
  if (envAddress && 
      typeof envAddress === 'string' && 
      envAddress !== 'undefined' && 
      envAddress.trim() !== '' &&
      envAddress.startsWith('0x') &&
      envAddress.length === 42) {
    address = envAddress.trim()
    
  } else {
    
    address = DEPLOYED_CONTRACT_ADDRESS
  }
  
  // Final validation
  if (!address || address === 'undefined' || !address.startsWith('0x') || address.length !== 42) {
    console.error('[getContractAddress] Invalid address format, using hardcoded:', address)
    address = DEPLOYED_CONTRACT_ADDRESS
  }
  
  
  return address as Address
}

/**
 * Read contract method (view function)
 * Works without wallet provider (uses public RPC)
 * Includes retry logic for network issues
 */
export async function readContract(
  functionName: string,
  args: CalldataEncodable[] = [],
  provider?: any,
  retries: number = 3
): Promise<any> {
  let lastError: any = null

  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const client = getClient()
      const contractAddress = getContractAddress()

      const result = await client.readContract({
        address: contractAddress,
        functionName,
        args,
        jsonSafeReturn: true, // Convert to JSON-safe format
      })

      return result
    } catch (error: any) {
      lastError = error
      console.error(`Error reading contract function ${functionName} (attempt ${attempt + 1}/${retries}):`, error)
      
      // If it's a network error and we have retries left, wait and retry
      if (attempt < retries - 1 && (
        error?.message?.includes('fetch') ||
        error?.message?.includes('network') ||
        error?.message?.includes('Failed to fetch') ||
        error?.code === 'ECONNREFUSED' ||
        error?.code === 'ETIMEDOUT'
      )) {
        // Wait before retrying (exponential backoff)
        await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)))
        continue
      }
      
      // Provide more descriptive error messages
      if (error?.message?.includes('fetch') || error?.message?.includes('Failed to fetch')) {
        throw new Error(`Failed to connect to GenLayer RPC at ${process.env.NEXT_PUBLIC_GENLAYER_RPC_URL || 'https://studio.genlayer.com/api'}. Please check your network connection.`)
      }
      
      if (error?.message?.includes('contract')) {
        throw new Error(`Contract call failed: ${error.message}`)
      }
      
      throw error
    }
  }

  // If we exhausted all retries, throw the last error
  throw lastError
}

/**
 * Write contract method (write function)
 * Accepts Account object or Address string (for wallet integration)
 */
export async function writeContract(
  account: Account | Address | undefined,
  functionName: string,
  args: CalldataEncodable[] = [],
  value: bigint = 0n,
  provider?: any
): Promise<`0x${string}`> {
  try {
    // Resolve signer account robustly
    let signerAddress: string | undefined = typeof account === 'string' ? account : undefined
    if (!signerAddress && typeof window !== 'undefined' && (window as any).ethereum) {
      try {
        const eth = (window as any).ethereum
        // Prefer selectedAddress if wallet exposes it
        const sel: string | undefined = eth.selectedAddress
        if (sel && typeof sel === 'string') signerAddress = sel
        // If still missing, try eth_accounts first (no prompt)
        if (!signerAddress) {
          const acc0: string[] = await eth.request({ method: 'eth_accounts' })
          if (Array.isArray(acc0) && acc0.length > 0) signerAddress = acc0[0]
        }
        // Finally, request permission
        if (!signerAddress) {
          const accounts: string[] = await eth.request({ method: 'eth_requestAccounts' })
          signerAddress = Array.isArray(accounts) && accounts.length > 0 ? accounts[0] : undefined
        }
      } catch (e) {
        // ignore, will be handled by validation below
      }
    }
    if (!signerAddress || signerAddress === 'undefined') {
      throw new Error('Wallet address is undefined. Please connect your wallet before submitting.')
    }

    // Get contract address with validation
    const contractAddress = getContractAddress()
    
    if (!contractAddress) {
      throw new Error('Contract address is undefined. Please check NEXT_PUBLIC_CONTRACT_ADDRESS in .env.local')
    }

    // debug removed

    // Double-check address is valid
    if (!contractAddress) {
      throw new Error(`Contract address is invalid: ${contractAddress}. Please check NEXT_PUBLIC_CONTRACT_ADDRESS in .env.local`)
    }

    // Recreate client with signer, then use singleton
    attachSigner(provider, signerAddress as `0x${string}`)
    const client = getClient()

    // Ensure address is in correct format (must start with 0x)
    const normalizedAddress = contractAddress.startsWith('0x') 
      ? contractAddress 
      : `0x${contractAddress}`

    // debug removed

    // Prefer relying on provider-selected account to avoid address shape issues
    const payload: any = {
      address: normalizedAddress as Address,
      functionName,
      args,
      value,
    }
    
    return await client.writeContract(payload)
  } catch (error: any) {
    // Surface the original error for accurate diagnosis
    console.error('Error in writeContract (raw):', error)
    throw error
  }
}

/**
 * Wait for transaction receipt
 */
export async function waitForTransactionReceipt(
  hash: `0x${string}`,
  status: 'FINALIZED' | 'ACCEPTED' = 'FINALIZED',
  provider?: any
) {
  const client = getGenLayerClient(provider)
  const { TransactionStatus } = await import('genlayer-js/types')
  
  return client.waitForTransactionReceipt({
    hash: hash as any, // Type assertion for GenLayer transaction hash
    status: status === 'FINALIZED' ? TransactionStatus.FINALIZED : TransactionStatus.ACCEPTED,
  })
}


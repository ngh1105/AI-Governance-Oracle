import { getClient, attachSigner } from './glClient'
import type { Address, Account } from 'genlayer-js/types'
import type { CalldataEncodable } from 'genlayer-js/types'

export function getContractAddress(): Address {
  const fallback = '0x52a1B4f42f4b749BaFDBAcD8874805fd365b4f4F' as Address
  const env = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS
  if (typeof env === 'string' && env.startsWith('0x') && env.length === 42) return env as Address
  return fallback
}

export async function readContract(
  functionName: string,
  args: CalldataEncodable[] = [],
  provider?: any
): Promise<any> {
  const client = getClient()
  const address = getContractAddress()
  return client.readContract({ address, functionName, args, jsonSafeReturn: true })
}

export async function writeContract(
  account: Account | Address | undefined,
  functionName: string,
  args: CalldataEncodable[] = [],
  value: bigint = 0n,
  provider?: any,
  options?: {
    maxRetries?: number
    retryDelay?: number
  }
): Promise<`0x${string}`> {
  const signer = typeof account === 'string' ? (account as Address) : (account?.address as Address | undefined)
  
  if (!signer) {
    throw new Error('No account/signer provided')
  }
  
  if (!provider) {
    throw new Error('No provider provided. Please connect your wallet.')
  }
  
  // Attach signer (will reuse client if provider/address unchanged)
  attachSigner(provider, signer as any)
  const client = getClient()
  const address = getContractAddress()
  
  const maxRetries = options?.maxRetries ?? 3
  const retryDelay = options?.retryDelay ?? 1000
  
  let lastError: any
  
  // Retry logic with exponential backoff
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      console.log(`[writeContract] Attempt ${attempt + 1}/${maxRetries}: ${functionName}`, {
        functionName,
        args: args.map((a, i) => i === 1 ? `${String(a).substring(0, 50)}...` : a), // Truncate long args
        signer,
      })
      
      const tx = await client.writeContract({ address, functionName, args, value })
      
      console.log(`[writeContract] Transaction submitted: ${tx}`)
      return tx
    } catch (error: any) {
      lastError = error
      console.warn(`[writeContract] Attempt ${attempt + 1} failed:`, error?.message || error)
      
      // Don't retry on certain errors (validation errors, etc.)
      if (error?.message?.includes('validation') || 
          error?.message?.includes('invalid') ||
          error?.message?.includes('already exists')) {
        throw error
      }
      
      // Wait before retry (exponential backoff)
      if (attempt < maxRetries - 1) {
        const delay = retryDelay * Math.pow(2, attempt)
        await new Promise(resolve => setTimeout(resolve, delay))
      }
    }
  }
  
  throw lastError || new Error('Transaction submission failed after retries')
}

export async function waitForTransactionReceipt(
  hash: `0x${string}`,
  status: 'FINALIZED' | 'ACCEPTED' = 'ACCEPTED',
  options?: {
    timeout?: number
    retries?: number
    interval?: number
  }
) {
  const client = getClient()
  const { TransactionStatus } = await import('genlayer-js/types')
  
  const timeout = options?.timeout ?? 60000 // 60 seconds default
  const retries = options?.retries ?? 20
  const interval = options?.interval ?? 3000 // 3 seconds
  
  try {
    return await client.waitForTransactionReceipt({
      hash: hash as any,
      status: status === 'FINALIZED' ? TransactionStatus.FINALIZED : TransactionStatus.ACCEPTED,
      retries,
      interval,
    })
  } catch (error: any) {
    // If transaction was submitted but not yet accepted, log warning but don't fail
    console.warn(`Transaction ${hash} submitted but not yet ${status} within timeout. It may still be processing.`)
    throw error
  }
}



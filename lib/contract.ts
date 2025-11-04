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
  provider?: any
): Promise<`0x${string}`> {
  const signer = typeof account === 'string' ? (account as Address) : (account?.address as Address | undefined)
  attachSigner(provider, signer as any)
  const client = getClient()
  const address = getContractAddress()
  const tx = await client.writeContract({ address, functionName, args, value })
  return tx
}

export async function waitForTransactionReceipt(
  hash: `0x${string}`,
  status: 'FINALIZED' | 'ACCEPTED' = 'FINALIZED',
  provider?: any
) {
  const client = getClient()
  const { TransactionStatus } = await import('genlayer-js/types')
  return client.waitForTransactionReceipt({
    hash: hash as any,
    status: status === 'FINALIZED' ? TransactionStatus.FINALIZED : TransactionStatus.ACCEPTED,
  })
}



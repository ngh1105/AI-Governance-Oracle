/// <reference types="node" />

interface Window {
  ethereum?: {
    request: (args: { method: string; params?: any[] }) => Promise<any>
    isMetaMask?: boolean
    on?: (event: string, handler: (...args: any[]) => void) => void
    removeListener?: (event: string, handler: (...args: any[]) => void) => void
  }
}

declare namespace NodeJS {
  interface ProcessEnv {
    NEXT_PUBLIC_GENLAYER_RPC_URL?: string
    NEXT_PUBLIC_CONTRACT_ADDRESS?: string
    NEXT_PUBLIC_CHAIN_ID?: string
    NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID?: string
  }
}


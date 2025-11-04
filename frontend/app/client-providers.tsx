'use client'

import dynamic from 'next/dynamic'

// Dynamically import Providers to avoid chunk loading issues
const Providers = dynamic(() => import('./providers').then(mod => ({ default: mod.Providers })), {
  ssr: false,
  loading: () => (
    <div style={{ 
      minHeight: '100vh', 
      display: 'flex', 
      alignItems: 'center', 
      justifyContent: 'center',
      fontSize: '18px',
      color: '#666'
    }}>
      Loading...
    </div>
  ),
})

export default Providers


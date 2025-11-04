import type { Metadata } from 'next'
import { Outfit } from 'next/font/google'
import './globals.css'
import ClientProviders from './client-providers'
import ThemeWrapper from './ThemeWrapper'

const outfit = Outfit({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'AI Governance Oracle',
  description: 'Decentralized AI-powered proposal evaluation system on GenLayer',
  icons: {
    icon: [
      { url: '/favicon.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/favicon.png' }],
    shortcut: ['/favicon.png'],
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className={outfit.className}>
        <ThemeWrapper>
          <ClientProviders>{children}</ClientProviders>
        </ThemeWrapper>
      </body>
    </html>
  )
}

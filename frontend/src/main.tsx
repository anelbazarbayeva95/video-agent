import { StrictMode, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { createRoot } from 'react-dom/client'
import './tailwind.css'
import './index.css'
import AssetPackApp from './components/app/AssetPackApp.tsx'
import NoirLanding from './components/landing/NoirLanding.tsx'

function Root() {
  const [started, setStarted] = useState(false)
  // Cross-fade between the landing page and the app, starting each at the top.
  return (
    <AnimatePresence mode="wait" onExitComplete={() => window.scrollTo(0, 0)}>
      <motion.div
        key={started ? 'app' : 'landing'}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25 }}
      >
        {started
          ? <AssetPackApp onBack={() => setStarted(false)} />
          : <NoirLanding onStart={() => setStarted(true)} />}
      </motion.div>
    </AnimatePresence>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)

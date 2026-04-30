import { useEffect } from 'react'
import { App } from '@/lib/api'

const DEBOUNCE_MS = 500

export function useWindowPersist() {
  useEffect(() => {
    let timer: number | undefined
    const onResize = () => {
      if (timer) window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        App.PersistWindowSize(window.innerWidth, window.innerHeight).catch(() => {})
      }, DEBOUNCE_MS)
    }
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('resize', onResize)
      if (timer) window.clearTimeout(timer)
    }
  }, [])
}

import { useContext } from 'react'
import { ToastContext } from '../lib/contexts'

export function useToasts() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToasts must be used inside <ToastProvider>')
  return ctx
}

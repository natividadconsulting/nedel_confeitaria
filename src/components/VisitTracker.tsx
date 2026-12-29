'use client'

import { useEffect } from 'react'
import { trackVisit } from '@/lib/track'

export default function VisitTracker() {
  useEffect(() => { trackVisit() }, [])
  return null
}

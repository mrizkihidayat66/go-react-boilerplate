// A CSS media query as React state, so layout decisions that markup
// cannot express (an attribute like `inert`, a ref target) can react to
// the same breakpoint the Tailwind classes use.

import { useEffect, useState } from 'react'

/**
 * True while `query` matches. The initial value is read synchronously so
 * the first paint already has the right answer (no `false` flash at
 * desktop widths).
 */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window === 'undefined' ? false : window.matchMedia(query).matches,
  )

  useEffect(() => {
    const media = window.matchMedia(query)
    const update = () => setMatches(media.matches)

    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [query])

  return matches
}

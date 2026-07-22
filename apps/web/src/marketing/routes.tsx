/* eslint-disable react-refresh/only-export-components */
import { useEffect, useState, type AnchorHTMLAttributes, type MouseEvent } from 'react'

export type NavigationGuard = {
  shouldBlock: (destination: string, origin: string) => boolean
  onBlocked?: (destination: string, origin: string) => void
}

const navigationGuards: NavigationGuard[] = []
let acceptedLocation: string | null = null
let acceptedHistoryState: unknown

function currentLocation() {
  return `${window.location.pathname}${window.location.search}${window.location.hash}`
}

function destinationLocation(path: string) {
  try {
    const url = new URL(path, window.location.href)
    if (url.origin === window.location.origin) return `${url.pathname}${url.search}${url.hash}`
  } catch {
    // O history abaixo preserva a mensagem nativa para destinos inválidos.
  }
  return path
}

function lastNavigationGuard() {
  return navigationGuards.at(-1)
}

function isNavigationBlocked(destination: string, origin: string) {
  if (destination === origin) return false
  const guard = lastNavigationGuard()
  if (!guard || !guard.shouldBlock(destination, origin)) return false
  guard.onBlocked?.(destination, origin)
  return true
}

export function setNavigationGuard(guard: NavigationGuard) {
  navigationGuards.push(guard)
  let active = true

  return () => {
    if (!active) return
    active = false
    const index = navigationGuards.lastIndexOf(guard)
    if (index >= 0) navigationGuards.splice(index, 1)
  }
}

export function navigate(path: string, replace = false) {
  const origin = currentLocation()
  const destination = destinationLocation(path)
  if (isNavigationBlocked(destination, origin)) return false

  document.querySelector<HTMLElement>('.mk-main')?.scrollTo({ top: 0, behavior: 'auto' })
  if (replace) history.replaceState({}, '', path)
  else history.pushState({}, '', path)
  acceptedLocation = currentLocation()
  acceptedHistoryState = history.state
  window.dispatchEvent(new PopStateEvent('popstate'))
  window.scrollTo({ top: 0, behavior: 'auto' })
  return true
}

export function usePathname() {
  const [pathname, setPathname] = useState(window.location.pathname)

  useEffect(() => {
    acceptedLocation ??= currentLocation()
    acceptedHistoryState ??= history.state

    const update = () => {
      const destination = currentLocation()
      const origin = acceptedLocation ?? destination

      if (isNavigationBlocked(destination, origin)) {
        history.pushState(acceptedHistoryState, '', origin)
        return
      }

      acceptedLocation = destination
      acceptedHistoryState = history.state
      setPathname(window.location.pathname)
    }
    window.addEventListener('popstate', update)
    return () => window.removeEventListener('popstate', update)
  }, [])

  return pathname
}

export function Link({ href, children, onClick, target, download, ...props }: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { href: string }) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event)
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || target || download) return
    event.preventDefault()
    navigate(href)
  }

  return <a {...props} href={href} target={target} download={download} onClick={handleClick}>{children}</a>
}

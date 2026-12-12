"use client"

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react"

/** How far from the end still counts as "following" the newest message. */
const FOLLOW_MARGIN = 48

/**
 * Keeps the newest message in view while the operator is at the end of the
 * conversation, and leaves the reading position alone once they scroll up.
 * It works whether the box scrolls (desktop) or the whole page does (phone).
 */
export function useFollowLatest(itemCount: number) {
  // A state, not a ref object: the box only exists once there is a conversation to show,
  // and the scroll listener has to be attached when it appears.
  const [box, setBox] = useState<HTMLDivElement | null>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const following = useRef(true)
  const [behind, setBehind] = useState(false)

  const check = useCallback(() => {
    const end = endRef.current
    if (!box || !end) return
    const visibleBottom = Math.min(
      box.getBoundingClientRect().bottom,
      window.innerHeight
    )
    const atEnd =
      end.getBoundingClientRect().bottom - visibleBottom <= FOLLOW_MARGIN
    following.current = atEnd
    setBehind(!atEnd)
  }, [box])

  useEffect(() => {
    box?.addEventListener("scroll", check, { passive: true })
    window.addEventListener("scroll", check, { passive: true })
    return () => {
      box?.removeEventListener("scroll", check)
      window.removeEventListener("scroll", check)
    }
  }, [box, check])

  // Runs after each new message is in the DOM, before the browser paints it.
  useLayoutEffect(() => {
    if (following.current)
      endRef.current?.scrollIntoView?.({ block: "nearest" })
  }, [itemCount])

  const jumpToLatest = useCallback(() => {
    following.current = true
    setBehind(false)
    endRef.current?.scrollIntoView?.({ block: "nearest" })
  }, [])

  return { boxRef: setBox, endRef, behind, jumpToLatest }
}

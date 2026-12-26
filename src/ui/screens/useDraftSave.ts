import { useLayoutEffect } from 'react'
import { useApp, type Draft } from '../store'

/** 이력서부터 예산까지 같은 임시 칸을 쓴다. 회사 시작 시 지운 초안을 뒤늦게 덮어쓰지 않는다. */
export function useDraftSave(d: Draft) {
  const { vault } = useApp()
  useLayoutEffect(() => { vault.write('draft', d) }, [d, vault])
}

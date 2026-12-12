import { getBlob } from './db'
import type { Capture } from './types'

const fileName = (c: Capture) => `${(c.siteName || 'reference').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'reference'} ${c.id}.jpg`

/** 공유 창(사진에 저장 · 카톡 · 피그마 등). 안 되면 파일로 내려받기 */
export async function shareCapture(c: Capture): Promise<'shared' | 'downloaded' | 'cancel'> {
  const blob = await getBlob(c.id)
  if (!blob) throw new Error('원본 그림을 찾지 못했어요.')
  const file = new File([blob], fileName(c), { type: 'image/jpeg' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: c.siteName || '레퍼런스' })
      return 'shared'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancel'
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return 'downloaded'
}

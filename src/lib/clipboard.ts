// 클립보드에서 이미지나 글 가져오기

export interface ClipContent {
  images: Blob[]
  text: string
}

export const clipboardReadSupported = () => typeof navigator !== 'undefined' && !!navigator.clipboard?.read

/** 「붙여넣기」 버튼을 눌렀을 때. 브라우저가 허락을 물을 수 있고(아이폰은 「붙여넣기」 말풍선), 안 되면 예외. */
export async function readClipboard(): Promise<ClipContent> {
  const items = await navigator.clipboard.read()
  const out: ClipContent = { images: [], text: '' }
  for (const item of items) {
    for (const type of item.types) {
      if (type.startsWith('image/')) out.images.push(await item.getType(type))
      else if (type === 'text/plain' && !out.text) out.text = await (await item.getType(type)).text()
    }
  }
  return out
}

/** 붙여넣기 이벤트(길게 눌러 「붙여넣기」, Ctrl/Cmd+V)에서 */
export function fromPasteEvent(e: ClipboardEvent): ClipContent {
  const out: ClipContent = { images: [], text: '' }
  const dt = e.clipboardData
  if (!dt) return out
  for (const f of Array.from(dt.files)) if (f.type.startsWith('image/')) out.images.push(f)
  if (!out.images.length) {
    for (const it of Array.from(dt.items)) {
      if (it.kind === 'file' && it.type.startsWith('image/')) {
        const f = it.getAsFile()
        if (f) out.images.push(f)
      }
    }
  }
  out.text = dt.getData('text/plain') || ''
  return out
}

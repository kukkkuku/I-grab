// 사진 준비: 방향 바로잡기 · 크기 줄이기 · JPEG로 통일(저장 공간과 글자 읽기 속도를 위해)

/** 긴 변이 이 값을 넘으면 줄인다. 너무 줄이면 작은 글자를 못 읽고, 너무 크면 느리고 용량이 큰 균형점. */
export const MAX_EDGE = 2600

async function decode(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return img
  } finally {
    // decode가 끝난 뒤에는 주소를 풀어도 그림은 유지된다
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('이미지를 변환하지 못했어요.'))), 'image/jpeg', quality))
}

export interface PreparedImage {
  blob: Blob
  w: number
  h: number
}

/** 브라우저가 사진의 회전 정보(EXIF)를 적용해 그려 주므로, 캔버스에 그린 결과가 바로 올바른 방향이다. */
export async function prepareImage(src: Blob, maxEdge = MAX_EDGE): Promise<PreparedImage> {
  const img = await decode(src)
  const long = Math.max(img.naturalWidth, img.naturalHeight)
  if (!long) throw new Error('이미지를 읽지 못했어요.')
  const k = Math.min(1, maxEdge / long)
  const w = Math.max(1, Math.round(img.naturalWidth * k))
  const h = Math.max(1, Math.round(img.naturalHeight * k))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('이미지를 처리하지 못했어요.')
  ctx.fillStyle = '#fff' // 투명한 PNG(캡처 등)는 흰 바탕에
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(img, 0, 0, w, h)
  const blob = await toBlob(canvas, 0.88)
  canvas.width = 0
  canvas.height = 0
  return { blob, w, h }
}

/** 서재 표지용 작은 그림(data URL) */
export async function makeThumb(src: Blob, width = 240): Promise<string> {
  const img = await decode(src)
  const k = width / Math.max(1, img.naturalWidth)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = Math.max(1, Math.round(img.naturalHeight * k))
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  const url = canvas.toDataURL('image/jpeg', 0.7)
  canvas.width = 0
  canvas.height = 0
  return url
}

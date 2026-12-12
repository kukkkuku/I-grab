export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

export function fmtDate(t: number): string {
  const d = new Date(t)
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
}

/** 태그 입력: 쉼표 · 띄어쓰기 · # 로 나눈다 */
export function parseTags(s: string): string[] {
  return [...new Set(s.split(/[,\s#]+/).map((t) => t.trim()).filter(Boolean))].slice(0, 20)
}

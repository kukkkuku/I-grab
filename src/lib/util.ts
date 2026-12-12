export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

export function fmtDate(t: number): string {
  const d = new Date(t)
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
}

/** 태그 입력: 쉼표 · 띄어쓰기 · # 로 나눈다 */
export function parseTags(s: string): string[] {
  return [...new Set(s.split(/[,\s#]+/).map((t) => t.trim()).filter(Boolean))].slice(0, 20)
}

/** 새 스크랩북 표시: 저장할 때 사이트 이름으로 만든다 */
export const NEW_BOOK = '__new__'

/** 같은 이름이 있으면 뒤에 2, 3…을 붙인다 */
export function uniqueName(name: string, taken: string[]): string {
  if (!taken.includes(name)) return name
  for (let i = 2; ; i++) if (!taken.includes(`${name} ${i}`)) return `${name} ${i}`
}

/** 사이트가 없을 때 새 스크랩북 이름 */
export function dateBookName(t = Date.now()): string {
  const d = new Date(t)
  return `스크랩 ${d.getMonth() + 1}.${d.getDate()}`
}

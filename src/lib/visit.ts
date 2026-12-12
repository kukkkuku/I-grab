// 「사이트에 다녀왔다」 기록: 사이트를 열면 적어 두고, 앱으로 돌아오면 그 사이트 캡쳐를 붙여넣을지 묻는다.
const KEY = 'dr-visit'
/** 이 시간이 지나면 다녀온 기록을 묻지 않는다 */
const TTL = 3 * 60 * 60 * 1000

export interface Visit {
  siteId: string
  at: number
}
export function markVisit(siteId: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ siteId, at: Date.now() }))
  } catch {
    /* 저장 못 하면 돌아왔을 때 묻지 않을 뿐 */
  }
}
export function readVisit(): Visit | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null') as Visit | null
    if (!v || Date.now() - v.at > TTL) return null
    return v
  } catch {
    return null
  }
}
export function clearVisit() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* 무시 */
  }
}

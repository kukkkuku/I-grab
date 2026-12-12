import type { Site } from './types'

// 처음부터 들어 있는 레퍼런스 사이트. 주소는 검색으로 실제 사이트를 확인한 것만 넣는다.
// 순서 · 분류는 「디자인 다시 시작한다면 무조건 볼 레퍼런스 사이트 7」 + UX에 자주 쓰는 3곳.
export const BUILTIN_SITES: Site[] = [
  { id: 'cosmos', name: 'Cosmos', url: 'https://www.cosmos.so/', category: '고감도 이미지', note: '취향 좋은 이미지를 모아 무드보드 만들기', builtin: true, order: 1 },
  { id: 'tbi', name: 'The Brand Identity', url: 'https://the-brandidentity.com/', category: '로고', note: '그래픽 · 아이덴티티 작업 큐레이션', builtin: true, order: 2 },
  { id: 'tagwalk', name: 'Tagwalk', url: 'https://www.tag-walk.com/', category: '패션 트렌드', note: '런웨이 룩을 키워드로 찾는 패션 검색', builtin: true, order: 3 },
  { id: 'sos', name: 'Site of Sites', url: 'https://www.siteofsites.co/', category: '웹 디자인', note: '매주 골라 올리는 웹사이트 아카이브', builtin: true, order: 4 },
  { id: 'brandnew', name: 'Brand New', url: 'https://www.underconsideration.com/brandnew/', category: '브랜딩', note: '새 로고 · 리브랜딩 소개와 비평', builtin: true, order: 5 },
  { id: 'designreviewed', name: 'Design Reviewed', url: 'https://www.designreviewed.com/', category: '트렌드 디깅', note: '150년 그래픽 디자인 자료 아카이브', builtin: true, order: 6 },
  { id: 'dieline', name: 'Dieline', url: 'https://thedieline.com/', category: '패키지 디자인', note: '패키지 디자인 소식 · 사례', builtin: true, order: 7 },
  { id: 'mobbin', name: 'Mobbin', url: 'https://mobbin.com/', category: '앱 UI', note: '실제 앱 화면 · 흐름 모음', builtin: true, order: 8 },
  { id: 'awwwards', name: 'Awwwards', url: 'https://www.awwwards.com/', category: '웹 디자인', note: '웹 디자인 어워드 · 오늘의 사이트', builtin: true, order: 9 },
  { id: 'arena', name: 'Are.na', url: 'https://www.are.na/', category: '고감도 이미지', note: '링크 · 이미지를 채널로 모으는 리서치 도구', builtin: true, order: 10 },
]

export const hostOf = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

/** 주소 앞에 https:// 가 없으면 붙인다 */
export function normalizeUrl(raw: string): string | null {
  const s = raw.trim()
  if (!s) return null
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`)
    if (!u.hostname.includes('.')) return null
    return u.href
  } catch {
    return null
  }
}

/** 사이트별 색(이니셜 배지용): 이름으로 정해져 늘 같다 */
const BADGE = ['#e9d5c3', '#d6e4d0', '#d3dceb', '#efd6dc', '#e7e1c4', '#d9d3ea', '#cfe5e3', '#f0dcc8']
export function badgeColor(s: string): string {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return BADGE[h % BADGE.length]
}

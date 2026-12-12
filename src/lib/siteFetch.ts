// 브라우저는 다른 사이트 화면을 직접 가져올 수 없어서(CORS), 무료 글 추출 서비스 r.jina.ai를 거친다(eReader와 같음).
// 이 서비스는 사이트를 실제 브라우저로 열어 스크립트가 그린 뒤의 HTML을 돌려준다. 서비스가 열 주소를 알게 된다.
const READER = 'https://r.jina.ai/'
const TIMEOUT_MS = 45000

export class SiteError extends Error {}

/** 그림 주소를 스크립트가 나중에 넣는 사이트(Cosmos 등)인지: 그림 태그는 많은데 주소가 빈 게 절반이 넘으면 */
function imagesMissing(html: string): boolean {
  const tags = html.match(/<img\b[^>]*>/gi) ?? []
  if (tags.length < 4) return false
  const empty = tags.filter((t) => !/\s(src|srcset|data-src)=["'][^"']/i.test(t)).length
  return empty / tags.length > 0.5
}

/** 사이트가 자동 접속을 막았을 때 돌아오는 화면(CloudFront · Cloudflare 등)인지 */
function blockedPage(html: string): boolean {
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 3000)
  return /\b(403|401|429) ERROR\b|Request blocked|Access Denied|Attention Required|Just a moment\.\.\.|Enable JavaScript and cookies to continue|verify you are human|captcha/i.test(text) && text.length < 2500
}

const BLOCKED = '이 사이트가 앱 안에서 보기를 막았어요(자동 접속 차단). 나침반 버튼으로 Safari에서 열어 캡쳐한 뒤 「사진 · 붙여넣기」로 넣어 주세요.'

export async function fetchSiteHtml(url: string, signal?: AbortSignal): Promise<string> {
  const html = await fetchOnce(url, signal)
  // 사이트가 자동 접속을 막았으면 우회하지 않고 Safari로 열도록 안내한다
  if (blockedPage(html)) throw new SiteError(BLOCKED)
  if (!imagesMissing(html)) return html
  // 그림이 다 뜰 때까지 기다려 달라고 다시 부탁한다(최대 15초)
  try {
    const again = await fetchOnce(url, signal, { 'X-Wait-For-Selector': 'img[src]', 'X-Timeout': '15' })
    return again
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    return html
  }
}

async function fetchOnce(url: string, signal?: AbortSignal, extra?: Record<string, string>): Promise<string> {
  const ac = new AbortController()
  let timedOut = false
  const timer = window.setTimeout(() => {
    timedOut = true
    ac.abort()
  }, TIMEOUT_MS)
  const onAbort = () => ac.abort()
  signal?.addEventListener('abort', onAbort)
  let res: Response
  try {
    res = await fetch(READER + url.trim(), { signal: ac.signal, headers: { 'X-Return-Format': 'html', ...extra } })
  } catch (e) {
    if (timedOut) throw new SiteError('45초 안에 응답이 없었어요. 다시 불러오거나 Safari로 열어 주세요.')
    if ((e as Error).name === 'AbortError') throw e
    throw new SiteError('사이트를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.')
  } finally {
    window.clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
  if (res.status === 429) throw new SiteError('무료 불러오기 한도를 잠깐 넘었어요. 1분쯤 뒤에 다시 해 보세요.')
  const raw = await res.text()
  const warn = /Target URL returned error (\d{3})/i.exec(raw)
  if (warn || !res.ok) throw new SiteError(`이 사이트가 앱 안에서 열기를 막았어요(${warn?.[1] ?? res.status}). Safari로 열어서 캡쳐해 주세요.`)
  if (raw.replace(/<[^>]+>/g, '').trim().length < 20 && !/<img/i.test(raw)) throw new SiteError('화면이 비어 있어요. 로그인이 필요한 사이트일 수 있어요. Safari로 열어 주세요.')
  return raw
}

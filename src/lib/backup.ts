import { exportAll, importAll } from './db'
import { fmtDate } from './util'

/** 백업 파일(캡쳐 그림 포함 JSON)을 만들어 공유 시트로 보내거나 내려받는다. 설정 · 스크랩북 ⋯ 메뉴에서 같이 쓴다 */
export async function makeBackup() {
  const b = await exportAll()
  const name = `I-grab 백업 ${fmtDate(Date.now())}.json`
  const f = new File([b], name, { type: 'application/json' })
  if (navigator.canShare?.({ files: [f] })) {
    try {
      await navigator.share({ files: [f] })
      return
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(b)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/** 백업 파일을 가져오고 안내 문구를 돌려준다 */
export async function restoreBackup(f: File): Promise<string> {
  try {
    const n = await importAll(f)
    return `캡쳐 ${n}장을 가져왔어요.`
  } catch (er) {
    return (er as Error).message || '가져오지 못했어요.'
  }
}

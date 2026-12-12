// 폴더 캐릭터 일러스트: 굵은 갈색 선 + 파스텔 색 + 얼굴 · 팔 · 다리.
// 색 · 표정은 폴더 id로 정해져 늘 같은 모습이고, 비어 있으면 눈을 감고 졸고, 책이 있으면 종이가 삐죽 나온다.

export const INK = '#3a3330'
const COLORS: { front: string; back: string }[] = [
  { front: '#fbdcbd', back: '#f4c698' }, // 살구
  { front: '#ee8d63', back: '#df7448' }, // 주황
  { front: '#86b8e2', back: '#6ea6d8' }, // 하늘
  { front: '#cdd48f', back: '#b9c277' }, // 올리브
  { front: '#bfbfbf', back: '#a6a6a6' }, // 회색
]

function hash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h
}

const sw = { stroke: INK, strokeWidth: 2.6, strokeLinejoin: 'round', strokeLinecap: 'round' } as const

/** 얼굴: 눈 · 입 · 볼. mood 0~2 = 깨어 있는 표정, sleepy = 졸린 얼굴 */
export function Face({ cx, cy, mood, sleepy, scale = 1 }: { cx: number; cy: number; mood: number; sleepy?: boolean; scale?: number }) {
  const eyeY = cy
  return (
    <g transform={`translate(${cx} ${cy}) scale(${scale}) translate(${-cx} ${-cy})`}>
      {sleepy ? (
        <g fill="none" {...sw} strokeWidth={2.2}>
          <path d={`M${cx - 17} ${eyeY} q4 3.5 8 0`} />
          <path d={`M${cx + 9} ${eyeY} q4 3.5 8 0`} />
          <ellipse cx={cx} cy={cy + 8} rx="3" ry="2" fill={INK} stroke="none" />
        </g>
      ) : (
        <g>
          <circle cx={cx - 13} cy={eyeY} r="2.5" fill={INK} />
          <circle cx={cx + 13} cy={eyeY} r="2.5" fill={INK} />
          {mood === 0 && <path d={`M${cx - 6} ${cy + 7} h12`} fill="none" {...sw} strokeWidth={2.2} />}
          {mood === 1 && <path d={`M${cx - 6} ${cy + 5} q6 6 12 0`} fill="none" {...sw} strokeWidth={2.2} />}
          {mood === 2 && <ellipse cx={cx} cy={cy + 7} rx="5" ry="3.4" fill="#fff" {...sw} strokeWidth={2} />}
        </g>
      )}
      <circle cx={cx - 22} cy={cy + 6} r="4.2" fill="#e9a6c4" opacity="0.85" />
      <circle cx={cx + 22} cy={cy + 6} r="4.2" fill="#e9a6c4" opacity="0.85" />
    </g>
  )
}

/** 폴더 캐릭터. count = 안에 든 개수(종이가 삐죽 나온다), empty면 졸고 있다 */
export default function FolderChar({ id, count, className = '' }: { id: string; count: number; className?: string }) {
  const h = hash(id)
  const c = COLORS[h % COLORS.length]
  const mood = (h >> 3) % 3
  const papers = Math.min(count, 3)
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <ellipse cx="50" cy="94" rx="30" ry="3.6" fill="#000" opacity="0.08" />
      {/* 다리 */}
      <path d="M38 72 V90 H47 M62 72 V90 H71" fill="none" {...sw} />
      {/* 삐죽 나온 종이 */}
      {papers >= 1 && <rect x="50" y="3" width="18" height="22" rx="1.5" fill="#fff" transform="rotate(-7 59 14)" {...sw} strokeWidth={2.2} />}
      {papers >= 2 && <rect x="64" y="5" width="18" height="22" rx="1.5" fill="#f4f1ea" transform="rotate(9 73 16)" {...sw} strokeWidth={2.2} />}
      {papers >= 3 && <rect x="34" y="6" width="18" height="22" rx="1.5" fill="#fff" transform="rotate(-14 43 17)" {...sw} strokeWidth={2.2} />}
      {/* 뒷면(탭) */}
      <path d="M10 22 a4 4 0 0 1 4 -4 H38 a4 4 0 0 1 3 1.4 L46 25 H88 a4 4 0 0 1 4 4 V72 H10 Z" fill={c.back} {...sw} />
      {/* 앞면 */}
      <path d="M10 30 a4 4 0 0 1 4 -4 H88 a4 4 0 0 1 4 4 V70 a4 4 0 0 1 -4 4 H14 a4 4 0 0 1 -4 -4 Z" fill={c.front} {...sw} />
      {/* 팔 */}
      <path d="M10 50 q-7 3 -5 10 M92 50 q7 3 5 10" fill="none" {...sw} />
      <Face cx={51} cy={47} mood={mood} sleepy={count === 0} />
    </svg>
  )
}

/** 「새 폴더」: 점선으로만 그린 빈 폴더 + 더하기 */
export function NewFolderChar({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <ellipse cx="50" cy="94" rx="30" ry="3.6" fill="#000" opacity="0.05" />
      <path d="M38 72 V90 H47 M62 72 V90 H71" fill="none" stroke={INK} strokeOpacity="0.45" strokeWidth="2.4" strokeDasharray="4 4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10 22 a4 4 0 0 1 4 -4 H38 a4 4 0 0 1 3 1.4 L46 25 H88 a4 4 0 0 1 4 4 V70 a4 4 0 0 1 -4 4 H14 a4 4 0 0 1 -4 -4 Z" fill="#fff" fillOpacity="0.6" stroke={INK} strokeOpacity="0.55" strokeWidth="2.4" strokeDasharray="5 4.5" strokeLinejoin="round" />
      <path d="M50 38 V62 M38 50 H62" stroke={INK} strokeOpacity="0.7" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  )
}

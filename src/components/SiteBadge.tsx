import { badgeColor } from '../lib/sites'

/** 사이트 이니셜 배지(사이트 그림을 외부에서 받지 않는다) */
export default function SiteBadge({ name, size = 44 }: { name: string; size?: number }) {
  const ch = (name.replace(/^the\s+/i, '').trim()[0] || '?').toUpperCase()
  return (
    <span
      aria-hidden
      className="flex flex-none items-center justify-center rounded-2xl font-bold text-ink/80"
      style={{ width: size, height: size, background: badgeColor(name), fontSize: size * 0.42 }}
    >
      {ch}
    </span>
  )
}

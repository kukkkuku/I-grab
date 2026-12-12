import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

if (__PWA__) {
  void import('virtual:pwa-register').then(({ registerSW }) =>
    registerSW({
      immediate: true,
      // 홈 화면 앱은 다시 열어도 새로 불러오지 않을 때가 많아서, 앱으로 돌아올 때마다 새 버전이 있는지 확인한다
      onRegisteredSW(_url, reg) {
        if (!reg) return
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') void reg.update().catch(() => {})
        })
      },
    }),
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)

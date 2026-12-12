export interface Site {
  id: string
  name: string
  url: string
  /** 분류(고감도 이미지 · 로고 · 웹 디자인 …) */
  category: string
  /** 한 줄 설명 */
  note?: string
  /** 앱에 처음부터 들어 있는 사이트(지우면 숨김 처리) */
  builtin?: boolean
  hidden?: boolean
  order: number
}

/** 스크랩북(캡쳐 모음). 코드에서는 예전 이름 Folder를 그대로 쓴다(저장된 자료와 맞추려고) */
export interface Folder {
  id: string
  name: string
  created: number
  /** 이 스크랩북이 들어 있는 폴더 */
  shelfId?: string
}

/** 폴더: 스크랩북 여러 권을 묶는 상위 칸 */
export interface Shelf {
  id: string
  name: string
  created: number
}

export interface Capture {
  id: string
  siteId?: string
  /** 사이트를 지워도 어디서 모았는지 남도록 이름 · 주소를 함께 적어 둔다 */
  siteName?: string
  siteUrl?: string
  /** 캡쳐한 페이지 주소(선택) */
  pageUrl?: string
  /** 「그림 고르기」로 담은 그림의 원래 주소 */
  imageUrl?: string
  folderId?: string
  tags: string[]
  memo: string
  w: number
  h: number
  /** 목록용 작은 그림(data URL) */
  thumb: string
  created: number
  /** 휴지통에 넣은 시각(30일 뒤 지움) */
  deletedAt?: number
}

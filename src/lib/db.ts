import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Capture, Folder, Shelf, Site } from './types'
import { BUILTIN_SITES } from './sites'

interface Schema extends DBSchema {
  sites: { key: string; value: Site }
  folders: { key: string; value: Folder }
  /** 폴더(스크랩북을 묶는 상위 칸) */
  shelves: { key: string; value: Shelf }
  captures: { key: string; value: Capture; indexes: { created: number } }
  /** 캡쳐 원본 그림(캡쳐 id → JPEG) */
  blobs: { key: string; value: Blob }
}

const TRASH_DAYS = 30

let dbp: Promise<IDBPDatabase<Schema>> | null = null
function db() {
  dbp ??= openDB<Schema>('design-reference', 2, {
    upgrade(d, oldVersion) {
      if (oldVersion < 1) {
        d.createObjectStore('sites', { keyPath: 'id' })
        d.createObjectStore('folders', { keyPath: 'id' })
        d.createObjectStore('captures', { keyPath: 'id' }).createIndex('created', 'created')
        d.createObjectStore('blobs')
      }
      if (oldVersion < 2) d.createObjectStore('shelves', { keyPath: 'id' })
    },
  })
  return dbp
}

// ---- 사이트 ----
/** 내장 사이트는 저장소에 없으면 넣고, 사용자가 고친 값(숨김 등)은 그대로 둔다 */
export async function listSites(): Promise<Site[]> {
  const d = await db()
  const saved = await d.getAll('sites')
  const have = new Set(saved.map((s) => s.id))
  const missing = BUILTIN_SITES.filter((s) => !have.has(s.id))
  if (missing.length) {
    const tx = d.transaction('sites', 'readwrite')
    for (const s of missing) void tx.store.put(s)
    await tx.done
  }
  return [...saved, ...missing].sort((a, b) => a.order - b.order)
}
export async function putSite(s: Site) {
  await (await db()).put('sites', s)
}
export async function removeSite(s: Site) {
  // 내장 사이트는 지우면 다음에 또 생기므로 숨김으로
  if (s.builtin) await putSite({ ...s, hidden: true })
  else await (await db()).delete('sites', s.id)
}
export async function restoreBuiltins() {
  const d = await db()
  for (const s of await d.getAll('sites')) if (s.builtin && s.hidden) await d.put('sites', { ...s, hidden: false })
}

// ---- 폴더(스크랩북을 묶는 상위 칸) ----
export async function listShelves(): Promise<Shelf[]> {
  return (await (await db()).getAll('shelves')).sort((a, b) => a.created - b.created)
}
export async function putShelf(f: Shelf) {
  await (await db()).put('shelves', f)
}
/** 폴더를 지우면 안의 스크랩북은 폴더 밖으로 */
export async function removeShelf(id: string) {
  const d = await db()
  const tx = d.transaction(['shelves', 'folders'], 'readwrite')
  await tx.objectStore('shelves').delete(id)
  const fs = tx.objectStore('folders')
  for (const f of await fs.getAll()) if (f.shelfId === id) await fs.put({ ...f, shelfId: undefined })
  await tx.done
}

// ---- 스크랩북(코드 이름 folder) ----
export async function listFolders(): Promise<Folder[]> {
  return (await (await db()).getAll('folders')).sort((a, b) => a.created - b.created)
}
export async function putFolder(f: Folder) {
  await (await db()).put('folders', f)
}
/** 스크랩북을 지우면 안의 캡쳐는 「스크랩북 없음」으로 */
export async function removeFolder(id: string) {
  const d = await db()
  const tx = d.transaction(['folders', 'captures'], 'readwrite')
  await tx.objectStore('folders').delete(id)
  const cs = tx.objectStore('captures')
  for (const c of await cs.getAll()) if (c.folderId === id) await cs.put({ ...c, folderId: undefined })
  await tx.done
}

// ---- 캡쳐 ----
async function allCaptures(): Promise<Capture[]> {
  return (await (await db()).getAll('captures')).sort((a, b) => b.created - a.created)
}
export async function listCaptures(): Promise<Capture[]> {
  return (await allCaptures()).filter((c) => !c.deletedAt)
}
export async function listTrash(): Promise<Capture[]> {
  return (await allCaptures()).filter((c) => c.deletedAt).sort((a, b) => b.deletedAt! - a.deletedAt!)
}
export async function addCapture(c: Capture, blob: Blob) {
  const d = await db()
  const tx = d.transaction(['captures', 'blobs'], 'readwrite')
  await tx.objectStore('blobs').put(blob, c.id)
  await tx.objectStore('captures').put(c)
  await tx.done
}
export async function putCapture(c: Capture) {
  await (await db()).put('captures', c)
}
export async function getBlob(id: string): Promise<Blob | undefined> {
  return (await db()).get('blobs', id)
}
export async function trashCaptures(ids: string[], on: boolean) {
  const d = await db()
  const tx = d.transaction('captures', 'readwrite')
  for (const id of ids) {
    const c = await tx.store.get(id)
    if (c) await tx.store.put({ ...c, deletedAt: on ? Date.now() : undefined })
  }
  await tx.done
}
export async function purgeCapture(id: string) {
  const d = await db()
  const tx = d.transaction(['captures', 'blobs'], 'readwrite')
  await tx.objectStore('captures').delete(id)
  await tx.objectStore('blobs').delete(id)
  await tx.done
}
/** 앱을 열 때: 휴지통에서 30일 지난 것을 지운다 */
export async function purgeOldTrash() {
  const limit = Date.now() - TRASH_DAYS * 864e5
  for (const c of await listTrash()) if (c.deletedAt! < limit) await purgeCapture(c.id)
}

// ---- 백업 ----
function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(r.result as string)
    r.onerror = () => rej(r.error)
    r.readAsDataURL(b)
  })
}
export async function exportAll(): Promise<Blob> {
  const d = await db()
  const captures = await d.getAll('captures')
  const images: Record<string, string> = {}
  for (const c of captures) {
    const b = await d.get('blobs', c.id)
    if (b) images[c.id] = await blobToDataUrl(b)
  }
  const data = { app: 'design-reference', v: 2, at: Date.now(), sites: await d.getAll('sites'), shelves: await d.getAll('shelves'), folders: await d.getAll('folders'), captures, images }
  return new Blob([JSON.stringify(data)], { type: 'application/json' })
}
/** 백업 파일을 합친다(같은 id는 백업 쪽으로 덮어씀). 들어온 캡쳐 수를 돌려준다 */
export async function importAll(file: Blob): Promise<number> {
  const data = JSON.parse(await file.text()) as { app?: string; sites?: Site[]; shelves?: Shelf[]; folders?: Folder[]; captures?: Capture[]; images?: Record<string, string> }
  if (data.app !== 'design-reference') throw new Error('이 앱의 백업 파일이 아니에요.')
  const d = await db()
  for (const s of data.sites ?? []) await d.put('sites', s)
  for (const f of data.shelves ?? []) await d.put('shelves', f)
  for (const f of data.folders ?? []) await d.put('folders', f)
  let n = 0
  for (const c of data.captures ?? []) {
    const url = data.images?.[c.id]
    if (!url) continue
    const blob = await (await fetch(url)).blob()
    await addCapture(c, blob)
    n++
  }
  return n
}

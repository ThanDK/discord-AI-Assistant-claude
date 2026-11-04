// The page's shared state: the last GET /api/state (S), who is signed in (ME), the router and
// the action registries the pages fill in. The shell (main.js) sets the render function.
import { api } from './api.js'

export const app = { S: null, ME: null, logsTab: 'audit', logFilter: '', devlogLevel: 'info', devlogFilter: '' }

// data-action="name" (click / Enter) and data-change="name" (change / input) handlers.
export const ACTIONS = {}
export const CHANGES = {}

export const NAV = [
  { id: 'overview', label: 'ภาพรวม', icon: 'home' },
  { id: 'bot', label: 'บอต', icon: 'bot' },
  { id: 'workspaces', label: 'Workspace', icon: 'folder' },
  { id: 'usage', label: 'การใช้งาน', icon: 'clock' },
  { id: 'people', label: 'ผู้ใช้', icon: 'users', badge: () => app.S?.pending.length ?? 0 },
  { id: 'channels', label: 'ห้อง', icon: 'hash' },
  { id: 'permissions', label: 'สิทธิ์', icon: 'shield' },
  { id: 'access', label: 'การเข้าถึง', icon: 'globe' },
  { id: 'system', label: 'ระบบ', icon: 'sliders' },
  { id: 'logs', label: 'บันทึก', icon: 'list' },
  // ROADMAP 2.3: the director's admin pages, one entry each, under a heading (`section`).
  { id: 'activity', label: 'กิจกรรม director', icon: 'monitor', section: 'Director' },
  { id: 'director', label: 'ตั้งค่า director', icon: 'message' },
  { id: 'workers', label: 'Workers', icon: 'device' },
  { id: 'mcp', label: 'คลัง MCP', icon: 'external' },
  { id: 'account', label: 'บัญชี Claude', icon: 'key' },
]
export const route = () => {
  const r = location.hash.replace(/^#\/?/, '')
  return NAV.some(n => n.id === r) ? r : 'overview'
}

let render = () => {}
export const setRender = fn => { render = fn }
export const renderApp = () => render()

export async function reload() {
  app.S = await api('GET', '/api/state')
  app.ME = app.S.me
  renderApp()
}

export const userOf = id => app.S.users.find(u => u.id === id)
export const nameOf = id => userOf(id)?.name || app.S.pending.find(p => p.senderId === id)?.name || id
export const channelName = id => app.S.channels.find(c => c.id === id)?.name ?? id
export const isListening = c => !!(c.activeUntil && c.activeUntil > Date.now())

export function botStatus(st = app.S?.status) {
  if (st?.running && st?.serverUp) return { cls: 'on', text: 'ออนไลน์' }
  if (st?.running) return { cls: 'mid', text: 'กำลังเริ่ม' }
  return { cls: 'off', text: 'ออฟไลน์' }
}

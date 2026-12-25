import AsyncStorage from '@react-native-async-storage/async-storage'

const HISTORY_STORAGE_KEY = 'clibrary_mobile_scan_history'
const MAX_HISTORY_ITEMS = 20

export type ScanActivityType = 'search' | 'create' | 'add_copy'

export interface ScanActivityItem {
  id: string
  type: ScanActivityType
  title: string
  subtitle: string
  timestamp: string
}

export async function getScanHistory(): Promise<ScanActivityItem[]> {
  try {
    const raw = await AsyncStorage.getItem(HISTORY_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as ScanActivityItem[]) : []
  } catch {
    return []
  }
}

export async function addScanHistoryItem(
  item: Omit<ScanActivityItem, 'id' | 'timestamp'>
): Promise<ScanActivityItem[]> {
  const current = await getScanHistory()
  const entry: ScanActivityItem = {
    ...item,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
  }
  const next = [entry, ...current].slice(0, MAX_HISTORY_ITEMS)
  await AsyncStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next))
  return next
}

export async function clearScanHistory(): Promise<void> {
  await AsyncStorage.removeItem(HISTORY_STORAGE_KEY)
}

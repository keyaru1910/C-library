import { useEffect, useState } from 'react'
import { api } from '../api'
import { SearchIcon } from '../components/Icons'
import type { AuditLog, PageResponse } from '../types/library'
import { getAuditActionLabel } from '../utils/labels'

export function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([])
  const [actor, setActor] = useState('')
  const [error, setError] = useState<string | null>(null)

  const loadLogs = async (actorFilter = actor) => {
    setError(null)
    try {
      const data = await api<PageResponse<AuditLog>>(
        `/audit-logs?actor=${encodeURIComponent(actorFilter)}&size=40`
      )
      setLogs(data.content)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không tải được nhật ký hệ thống'
      )
    }
  }

  useEffect(() => {
    void loadLogs('')
  }, [])

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-[6px] bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] px-3.5 py-2.5 text-[13px] font-medium">
          {error}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault()
          void loadLogs(actor)
        }}
        className="flex gap-2 max-w-md"
      >
        <div className="relative flex-1">
          <SearchIcon className="w-4 h-4 text-[#5B6472] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={actor}
            onChange={(e) => setActor(e.target.value)}
            placeholder="Lọc theo tên tài khoản..."
            className="ui-input w-full pl-9"
          />
        </div>
        <button type="submit" className="ui-btn-secondary shrink-0">
          Lọc
        </button>
      </form>

      <div className="ui-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-[14px] text-left">
            <thead className="bg-[#F6F7F8] text-[13px] font-semibold text-[#5B6472] border-b border-[#D9DDE3]">
              <tr className="h-9">
                <th className="px-4">Thời gian</th>
                <th className="px-4">Người thực hiện</th>
                <th className="px-4">Hành động</th>
                <th className="px-4">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D9DDE3]">
              {logs.map((log) => (
                <tr key={log.id} className="h-10 hover:bg-[#F6F7F8] transition-colors">
                  <td className="px-4 py-2 text-[#5B6472] whitespace-nowrap tabular-nums">
                    {new Date(log.createdAt).toLocaleString('vi-VN')}
                  </td>
                  <td className="px-4 py-2 font-semibold text-[#111827]">
                    {log.actorUsername}
                  </td>
                  <td className="px-4 py-2">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-[6px] text-[13px] font-medium bg-[#F6F7F8] text-[#111827] border border-[#D9DDE3]">
                      {getAuditActionLabel(log.action)}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-[#5B6472]">{log.detail}</td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-10 text-center text-[#5B6472]"
                  >
                    Chưa có nhật ký nào.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

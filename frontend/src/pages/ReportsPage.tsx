import { useEffect, useState } from 'react'
import { api, authBlobUrl } from '../api'
import { DownloadIcon, RefreshIcon } from '../components/Icons'
import type {
  InventoryReportItem,
  OverdueReportItem,
  ReportSummary,
} from '../types/library'

export function ReportsPage() {
  const [summary, setSummary] = useState<ReportSummary | null>(null)
  const [overdue, setOverdue] = useState<OverdueReportItem[]>([])
  const [inventory, setInventory] = useState<InventoryReportItem[]>([])
  const [error, setError] = useState<string | null>(null)

  const loadReports = async () => {
    setError(null)
    try {
      const [s, o, inv] = await Promise.all([
        api<ReportSummary>('/reports/summary'),
        api<OverdueReportItem[]>('/reports/overdue'),
        api<InventoryReportItem[]>('/reports/inventory'),
      ])
      setSummary(s)
      setOverdue(o)
      setInventory(inv)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không tải được dữ liệu báo cáo'
      )
    }
  }

  useEffect(() => {
    void loadReports()
  }, [])

  const downloadCsv = async (path: string, filename: string) => {
    setError(null)
    try {
      const url = await authBlobUrl(path)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xuất tệp CSV thất bại')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-[#5B6472]">
          Tổng quan tồn kho, danh sách quá hạn và xuất báo cáo CSV mở trực tiếp trên Excel.
        </p>
        <button
          onClick={() => void loadReports()}
          className="ui-btn-secondary shrink-0"
        >
          <RefreshIcon className="w-4 h-4" />
          Làm mới số liệu
        </button>
      </div>

      {error && (
        <div className="rounded-[6px] bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] px-3.5 py-2.5 text-[13px] font-medium">
          {error}
        </div>
      )}

      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="ui-card p-4">
            <div className="text-[13px] font-medium text-[#5B6472]">
              Đầu sách / Bản sách
            </div>
            <div className="text-[20px] font-bold text-[#111827] mt-1 tabular-nums">
              {summary.totalTitles} / {summary.totalCopies}
            </div>
          </div>

          <div className="ui-card p-4">
            <div className="text-[13px] font-medium text-[#5B6472]">
              Sẵn sàng / Đang mượn
            </div>
            <div className="text-[20px] font-bold text-[#007A55] mt-1 tabular-nums">
              {summary.availableCopies} / {summary.borrowedCopies}
            </div>
          </div>

          <div className="ui-card p-4">
            <div className="text-[13px] font-medium text-[#5B6472]">
              Bạn đọc / Quá hạn
            </div>
            <div className="text-[20px] font-bold text-[#111827] mt-1 tabular-nums">
              {summary.totalReaders} /{' '}
              <span className="text-[#DC2626]">{summary.overdueItemsCount}</span>
            </div>
          </div>

          <div className="ui-card p-4">
            <div className="text-[13px] font-medium text-[#5B6472]">
              Tiền phạt chưa thu
            </div>
            <div className="text-[20px] font-bold text-[#DC2626] mt-1 tabular-nums">
              {Number(summary.unpaidFinesTotal).toLocaleString('vi-VN')} đ
            </div>
          </div>
        </div>
      )}

      {/* Báo cáo sách quá hạn */}
      <section className="ui-card overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#D9DDE3] flex flex-wrap justify-between items-center gap-3">
          <h2 className="font-bold text-[#111827] text-[14px]">
            Danh sách sách quá hạn ({overdue.length})
          </h2>
          <button
            onClick={() =>
              void downloadCsv('/reports/overdue/export', 'bao-cao-qua-han.csv')
            }
            className="ui-btn-primary h-8 px-3 text-[13px]"
          >
            <DownloadIcon className="w-3.5 h-3.5" />
            Xuất CSV Quá hạn
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[14px] text-left">
            <thead className="bg-[#F6F7F8] text-[13px] font-semibold text-[#5B6472] border-b border-[#D9DDE3]">
              <tr className="h-9">
                <th className="px-4">Bạn đọc</th>
                <th className="px-4">Sách & Mã vạch</th>
                <th className="px-4">Hạn trả</th>
                <th className="px-4">Số ngày quá hạn</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D9DDE3]">
              {overdue.map((item) => (
                <tr
                  key={item.loanItemId}
                  className="h-10 bg-[#FEF2F2]/50 hover:bg-[#FEF2F2] transition-colors"
                >
                  <td className="px-4 py-2">
                    <div className="font-semibold text-[#111827]">
                      {item.readerName}
                    </div>
                    <div className="text-[12px] text-[#5B6472]">
                      {item.readerCode}
                      {item.className ? ` • Lớp ${item.className}` : ''}
                    </div>
                  </td>
                  <td className="px-4 py-2">
                    <div className="font-semibold text-[#111827]">
                      {item.bookTitle}
                    </div>
                    <div className="text-[12px] text-[#5B6472]">
                      Mã vạch: {item.barcode} • Phiếu {item.loanCode}
                    </div>
                  </td>
                  <td className="px-4 py-2 text-[#111827] tabular-nums">
                    {item.dueDate}
                  </td>
                  <td className="px-4 py-2">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-[6px] text-[13px] font-semibold bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]">
                      {item.daysOverdue} ngày
                    </span>
                  </td>
                </tr>
              ))}
              {overdue.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-10 text-center text-[#5B6472]"
                  >
                    Không có bản sách nào đang quá hạn.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Báo cáo tồn kho */}
      <section className="ui-card overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#D9DDE3] flex flex-wrap justify-between items-center gap-3">
          <h2 className="font-bold text-[#111827] text-[14px]">
            Báo cáo tồn kho theo đầu sách ({inventory.length})
          </h2>
          <button
            onClick={() =>
              void downloadCsv('/reports/inventory/export', 'bao-cao-ton-kho.csv')
            }
            className="ui-btn-secondary h-8 px-3 text-[13px]"
          >
            <DownloadIcon className="w-3.5 h-3.5" />
            Xuất CSV Tồn kho
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[14px] text-left">
            <thead className="bg-[#F6F7F8] text-[13px] font-semibold text-[#5B6472] border-b border-[#D9DDE3]">
              <tr className="h-9">
                <th className="px-4">Đầu sách</th>
                <th className="px-4">Vị trí kệ</th>
                <th className="px-4">Tổng</th>
                <th className="px-4">Sẵn sàng</th>
                <th className="px-4">Đang mượn</th>
                <th className="px-4">Mất / Hỏng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D9DDE3]">
              {inventory.map((item) => (
                <tr key={item.bookId} className="h-10 hover:bg-[#F6F7F8] transition-colors">
                  <td className="px-4 py-2">
                    <div className="font-semibold text-[#111827]">{item.title}</div>
                    {item.isbn && (
                      <div className="text-[12px] text-[#5B6472]">
                        Mã ISBN: {item.isbn}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-2 text-[#5B6472]">
                    {item.shelfLocation ?? '—'}
                  </td>
                  <td className="px-4 py-2 font-bold text-[#111827] tabular-nums">
                    {item.totalCopies}
                  </td>
                  <td className="px-4 py-2 text-[#007A55] font-bold tabular-nums">
                    {item.availableCopies}
                  </td>
                  <td className="px-4 py-2 text-[#111827] tabular-nums">
                    {item.borrowedCopies}
                  </td>
                  <td className="px-4 py-2 text-[#DC2626] font-semibold tabular-nums">
                    {item.lostOrDamagedCopies}
                  </td>
                </tr>
              ))}
              {inventory.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-[#5B6472]"
                  >
                    Chưa có đầu sách nào trong kho.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

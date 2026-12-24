import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import type { BookCopy } from '../types/library'

interface BookLabelCardProps {
  copy: BookCopy
}

/**
 * Hiển thị tem nhãn QR Code cho bản sao sách và hỗ trợ in trực tiếp.
 */
export function BookLabelCard({ copy }: BookLabelCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('')

  useEffect(() => {
    let active = true
    QRCode.toDataURL(copy.barcode, {
      width: 180,
      margin: 1,
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url)
      })
      .catch(() => {
        if (active) setQrDataUrl('')
      })
    return () => {
      active = false
    }
  }, [copy.barcode])

  const handlePrint = () => {
    if (!qrDataUrl) return
    const win = window.open('', '_blank', 'width=420,height=340')
    if (!win) return

    const safeTitle = copy.bookTitle
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
    const safeBarcode = copy.barcode
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')

    win.document.write(`<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Tem sách ${safeBarcode}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 16px; display: flex; justify-content: center; }
    .label { border: 1px dashed #333; padding: 12px 16px; width: 260px; text-align: center; border-radius: 6px; }
    .brand { font-size: 11px; font-weight: bold; color: #007A55; letter-spacing: 0.5px; text-transform: uppercase; }
    .title { font-size: 13px; font-weight: 600; margin: 6px 0; color: #111; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .qr { width: 120px; height: 120px; margin: 4px auto; display: block; }
    .code { font-family: monospace; font-size: 14px; font-weight: bold; letter-spacing: 1px; margin-top: 4px; }
    @media print { body { margin: 0; } .label { border: 1px solid #ccc; } }
  </style>
</head>
<body>
  <div class="label">
    <div class="brand">C library</div>
    <div class="title">${safeTitle}</div>
    <img class="qr" src="${qrDataUrl}" alt="${safeBarcode}" />
    <div class="code">${safeBarcode}</div>
  </div>
  <script>
    window.onload = function () { window.print(); };
  </script>
</body>
</html>`)
    win.document.close()
  }

  return (
    <div className="bg-white border border-[#D9DDE3] rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
      <div className="flex items-center gap-4">
        {qrDataUrl ? (
          <img
            src={qrDataUrl}
            alt={`QR ${copy.barcode}`}
            className="w-24 h-24 rounded-lg border border-[#E5E7EB] p-1 bg-white shrink-0"
          />
        ) : (
          <div className="w-24 h-24 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] shrink-0" />
        )}
        <div className="space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#007A55]">
            Tem nhãn bản sao mới
          </div>
          <div className="text-sm font-semibold text-[#111827]">
            {copy.bookTitle}
          </div>
          <div className="text-xs font-mono font-semibold text-[#111827]">
            {copy.barcode}
          </div>
          {copy.bookIsbn && (
            <div className="text-xs text-[#5B6472]">ISBN: {copy.bookIsbn}</div>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={handlePrint}
        disabled={!qrDataUrl}
        className="w-full sm:w-auto px-4 py-2.5 rounded-lg text-sm font-semibold bg-[#111827] text-white hover:bg-[#1F2937] disabled:opacity-50 transition-colors shrink-0"
      >
        In tem QR
      </button>
    </div>
  )
}

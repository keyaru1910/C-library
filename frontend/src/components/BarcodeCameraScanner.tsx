import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react'
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'

interface BarcodeCameraScannerProps {
  /** Gọi khi quét được mã hợp lệ (đã chống lặp trong khoảng cooldown) */
  onDetected: (decodedText: string) => void
  /** Tạm dừng xử lý khi đang gọi API */
  paused?: boolean
  /** Khoảng thời gian (ms) bỏ qua cùng 1 mã vừa quét */
  cooldownMs?: number
  /** Tự động bật camera khi mở */
  autoStart?: boolean
}

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.CODABAR,
]

/**
 * Phát tiếng bíp ngắn bằng Web Audio API khi quét thành công.
 */
function playBeepSound() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const oscillator = ctx.createOscillator()
    const gain = ctx.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(1046.5, ctx.currentTime)
    gain.gain.setValueAtTime(0.08, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1)
    oscillator.connect(gain)
    gain.connect(ctx.destination)
    oscillator.start()
    oscillator.stop(ctx.currentTime + 0.1)
    setTimeout(() => {
      ctx.close().catch(() => {})
    }, 200)
  } catch {
    // Bỏ qua nếu trình duyệt chặn autoplay audio
  }
}

/**
 * Ưu tiên chọn mã ISBN (978/979) nếu ảnh chứa nhiều mã vạch cùng lúc.
 */
function pickBestDecodedCode(codes: string[]): string | null {
  const cleaned = codes.map((c) => c.trim()).filter(Boolean)
  if (cleaned.length === 0) return null
  const isbnMatch = cleaned.find((c) => /^(978|979)\d{10}$/.test(c))
  return isbnMatch ?? cleaned[0]
}

function loadHtmlImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = (err) => {
      URL.revokeObjectURL(url)
      reject(err)
    }
    img.src = url
  })
}

/**
 * Giải mã mã vạch/QR từ file ảnh bằng BarcodeDetector (nếu có) và
 * fallback sang ZXing (html5-qrcode) trên nhiều vùng cắt tăng tương phản.
 */
async function decodeBarcodeFromImageFile(
  file: File,
  tempElementId: string
): Promise<string> {
  const img = await loadHtmlImage(file)

  // 1. Thử native BarcodeDetector API (rất mạnh với ảnh tĩnh có nhiều mã vạch)
  type BrowserBarcodeDetector = {
    detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>
  }
  const DetectorCtor = (
    window as unknown as {
      BarcodeDetector?: new (opts?: { formats?: string[] }) => BrowserBarcodeDetector
    }
  ).BarcodeDetector

  if (DetectorCtor) {
    try {
      const detector = new DetectorCtor({
        formats: [
          'ean_13',
          'ean_8',
          'code_128',
          'code_39',
          'upc_a',
          'upc_e',
          'qr_code',
          'itf',
          'codabar',
        ],
      })
      const detected = await detector.detect(img)
      const best = pickBestDecodedCode(
        detected.map((d) => d.rawValue ?? '').filter(Boolean)
      )
      if (best) return best
    } catch {
      // Bỏ qua và chuyển sang fallback ZXing
    }
  }

  // 2. Fallback: cắt nhiều vùng ảnh + tăng tương phản để tách riêng từng mã vạch
  const regions = [
    { sy: 0, sh: 1 }, // Toàn ảnh
    { sy: 0, sh: 0.56 }, // Nửa trên (thường là mã ISBN 978...)
    { sy: 0.44, sh: 0.56 }, // Nửa dưới (thường là mã 893...)
    { sy: 0.2, sh: 0.6 }, // Vùng giữa
  ]

  const fileScanner = new Html5Qrcode(tempElementId, {
    formatsToSupport: SUPPORTED_FORMATS,
    verbose: false,
  })

  try {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')

    for (const region of regions) {
      if (!ctx) break
      const srcY = Math.floor(img.naturalHeight * region.sy)
      const srcH = Math.max(1, Math.floor(img.naturalHeight * region.sh))
      const srcW = img.naturalWidth
      const scale = Math.min(1, 1200 / Math.max(srcW, srcH))

      canvas.width = Math.max(1, Math.round(srcW * scale))
      canvas.height = Math.max(1, Math.round(srcH * scale))
      ctx.filter = 'grayscale(1) contrast(1.4)'
      ctx.drawImage(img, 0, srcY, srcW, srcH, 0, 0, canvas.width, canvas.height)

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/png')
      )
      if (!blob) continue

      const croppedFile = new File([blob], 'scan-crop.png', {
        type: 'image/png',
      })
      try {
        const result = await fileScanner.scanFile(croppedFile, false)
        const cleaned = result.trim()
        if (cleaned) return cleaned
      } catch {
        // Thử tiếp vùng cắt khác
      }
    }
  } finally {
    try {
      fileScanner.clear()
    } catch {
      // Bỏ qua lỗi dọn scanner tạm
    }
  }

  throw new Error('Không đọc được mã vạch từ ảnh')
}

/**
 * Thành phần Camera quét mã vạch (ISBN/Code-128) và QR Code dùng html5-qrcode.
 */
export function BarcodeCameraScanner({
  onDetected,
  paused = false,
  cooldownMs = 1800,
  autoStart = false,
}: BarcodeCameraScannerProps) {
  const regionId = useId().replace(/:/g, '_')
  const scannerRef = useRef<Html5Qrcode | null>(null)
  const lastScanRef = useRef<{ text: string; time: number }>({
    text: '',
    time: 0,
  })
  const onDetectedRef = useRef(onDetected)
  const pausedRef = useRef(paused)

  const [isScanning, setIsScanning] = useState(false)
  const [starting, setStarting] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)
  const [lastScannedCode, setLastScannedCode] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    onDetectedRef.current = onDetected
  }, [onDetected])

  useEffect(() => {
    pausedRef.current = paused
  }, [paused])

  const stopCamera = async () => {
    const instance = scannerRef.current
    if (!instance) {
      setIsScanning(false)
      return
    }
    try {
      if (instance.isScanning) {
        await instance.stop()
      }
      instance.clear()
    } catch {
      // Bỏ qua lỗi khi đóng camera
    } finally {
      scannerRef.current = null
      setIsScanning(false)
    }
  }

  const startCamera = async () => {
    if (starting || isScanning) return
    setErrorText(null)

    if (
      typeof window !== 'undefined' &&
      !window.isSecureContext &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1'
    ) {
      setErrorText(
        'Trình duyệt yêu cầu kết nối HTTPS để mở Camera khi truy cập qua mạng LAN. Bạn vẫn có thể dùng máy quét USB/Bluetooth hoặc nhập mã bên dưới.'
      )
      return
    }

    setStarting(true)
    // Đợi 1 frame để khung camera kịp mở kích thước trước khi html5-qrcode đo DOM
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve())
    })

    try {
      const scanner = new Html5Qrcode(regionId, {
        formatsToSupport: SUPPORTED_FORMATS,
        verbose: false,
      })
      scannerRef.current = scanner

      const scanConfig = {
        fps: 15,
        disableFlip: false,
        videoConstraints: {
          facingMode: 'environment',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        qrbox: (viewfinderWidth: number, viewfinderHeight: number) => ({
          width: Math.max(200, Math.min(Math.floor(viewfinderWidth * 0.82), 360)),
          height: Math.max(95, Math.min(Math.floor(viewfinderHeight * 0.36), 140)),
        }),
      }

      const handleDecodeSuccess = (decodedText: string) => {
        if (pausedRef.current) return
        const cleaned = decodedText.trim()
        if (!cleaned) return

        const now = Date.now()
        if (
          lastScanRef.current.text === cleaned &&
          now - lastScanRef.current.time < cooldownMs
        ) {
          return
        }

        lastScanRef.current = { text: cleaned, time: now }
        setLastScannedCode(cleaned)
        playBeepSound()
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          navigator.vibrate(70)
        }
        onDetectedRef.current(cleaned)
      }

      const handleDecodeError = () => {
        // Bỏ qua lỗi không nhận diện được khung hình
      }

      try {
        await scanner.start(
          { facingMode: 'environment' },
          scanConfig,
          handleDecodeSuccess,
          handleDecodeError
        )
      } catch (envErr) {
        // Một số webcam laptop/PC báo OverconstrainedError khi ép facingMode: environment,
        // nên thử lại với camera khả dụng đầu tiên ở độ phân giải HD.
        const cameras = await Html5Qrcode.getCameras().catch(() => [])
        if (cameras.length > 0) {
          await scanner.start(
            cameras[0].id,
            {
              fps: scanConfig.fps,
              disableFlip: scanConfig.disableFlip,
              qrbox: scanConfig.qrbox,
              videoConstraints: {
                deviceId: { exact: cameras[0].id },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
            },
            handleDecodeSuccess,
            handleDecodeError
          )
        } else {
          throw envErr
        }
      }
      setIsScanning(true)
    } catch (err) {
      scannerRef.current = null
      setIsScanning(false)
      const msg = err instanceof Error ? err.message : String(err)
      setErrorText(
        msg.includes('Permission') || msg.includes('NotAllowedError')
          ? 'Chưa được cấp quyền truy cập Camera. Vui lòng cho phép quyền Camera trên trình duyệt.'
          : `Không thể khởi động Camera: ${msg}`
      )
    } finally {
      setStarting(false)
    }
  }

  const handleScanImageFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setErrorText(null)
    const tempId = `${regionId}_file`
    let tempEl = document.getElementById(tempId)
    if (!tempEl) {
      tempEl = document.createElement('div')
      tempEl.id = tempId
      tempEl.style.position = 'fixed'
      tempEl.style.left = '-9999px'
      tempEl.style.top = '0'
      tempEl.style.width = '320px'
      tempEl.style.height = '240px'
      tempEl.style.opacity = '0'
      tempEl.style.pointerEvents = 'none'
      document.body.appendChild(tempEl)
    }

    try {
      const cleaned = await decodeBarcodeFromImageFile(file, tempId)
      setLastScannedCode(cleaned)
      playBeepSound()
      onDetectedRef.current(cleaned)
    } catch {
      setErrorText(
        'Không đọc được mã vạch từ ảnh vừa chọn. Hãy thử cắt gọn sát vào 1 mã vạch hoặc nhập số ISBN ở ô bên dưới.'
      )
    } finally {
      tempEl.remove()
    }
  }

  useEffect(() => {
    if (autoStart) {
      void startCamera()
    }
    return () => {
      void stopCamera()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="bg-white border border-[#D9DDE3] rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[#111827]">
            Camera quét mã vạch / QR
          </h3>
          <p className="text-xs text-[#5B6472]">
            Hỗ trợ mã vạch bản sao (Code-128), ISBN-13 và QR thẻ bạn đọc
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleScanImageFile(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-2 rounded-lg text-xs font-medium border border-[#D9DDE3] text-[#111827] hover:bg-[#F3F4F6] transition-colors"
          >
            Quét từ ảnh
          </button>
          {isScanning ? (
            <button
              type="button"
              onClick={() => void stopCamera()}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] hover:bg-[#FEE2E2] transition-colors"
            >
              Tắt Camera
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startCamera()}
              disabled={starting}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#007A55] text-white hover:bg-[#006647] disabled:opacity-60 transition-colors"
            >
              {starting ? 'Đang mở...' : 'Bật Camera'}
            </button>
          )}
        </div>
      </div>

      <div
        className={`relative overflow-hidden rounded-lg bg-[#111827] ${
          isScanning || starting ? 'min-h-[240px]' : 'h-0'
        }`}
      >
        <div id={regionId} className="w-full" />
        {isScanning && (
          <div className="px-3 py-1.5 bg-[#1F2937] text-[#D1D5DB] text-[11px] flex flex-wrap items-center justify-between gap-2">
            <span>
              Đưa <strong>1 mã vạch</strong> (ưu tiên mã ISBN ở trên) vào giữa
              khung, giữ cách cam 15–25cm để nét.
            </span>
            {lastScannedCode && (
              <span className="text-[#34D399] font-semibold">
                Đã nhận: <strong className="font-mono">{lastScannedCode}</strong>
              </span>
            )}
          </div>
        )}
      </div>

      {!isScanning && !starting && !errorText && (
        <div className="rounded-lg border border-dashed border-[#D9DDE3] bg-[#F9FAFB] py-6 px-4 text-center text-xs text-[#5B6472]">
          Nhấn <strong>Bật Camera</strong> để quét trực tiếp bằng điện thoại
          hoặc webcam, hoặc dùng ô nhập mã bên dưới cho máy quét USB/Bluetooth.
        </div>
      )}

      {errorText && (
        <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E]">
          {errorText}
        </div>
      )}
    </div>
  )
}

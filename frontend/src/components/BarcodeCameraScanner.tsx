import { useEffect, useId, useRef, useState } from 'react'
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
    try {
      const scanner = new Html5Qrcode(regionId, {
        formatsToSupport: SUPPORTED_FORMATS,
        verbose: false,
      })
      scannerRef.current = scanner

      await scanner.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 250, height: 150 },
          aspectRatio: 1.6,
        },
        (decodedText) => {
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
          playBeepSound()
          if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            navigator.vibrate(70)
          }
          onDetectedRef.current(cleaned)
        },
        () => {
          // Bỏ qua lỗi không nhận diện được khung hình
        }
      )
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

      <div
        className={`relative overflow-hidden rounded-lg bg-[#111827] ${
          isScanning ? 'min-h-[220px]' : 'h-0'
        }`}
      >
        <div id={regionId} className="w-full" />
      </div>

      {!isScanning && !errorText && (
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

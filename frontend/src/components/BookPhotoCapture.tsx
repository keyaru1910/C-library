import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import {
  CameraIcon,
  CheckIcon,
  CloseIcon,
  FlashIcon,
  ImageIcon,
  RefreshIcon,
  SparklesIcon,
} from './Icons'

interface BookPhotoCaptureProps {
  /** 'single': chụp 1 mặt bìa trước để tìm sách; 'double': chụp 2 mặt để thêm sách */
  variant: 'single' | 'double'
  /** Gọi khi người dùng bấm phân tích ảnh */
  onAnalyze: (frontImage: File, backImage?: File | null) => Promise<void> | void
  /** Đang gọi API AI */
  loading?: boolean
}

type CaptureSlot = 'front' | 'back'

const MAX_IMAGE_DIMENSION = 1600
const JPEG_QUALITY = 0.88

/**
 * Thu nhỏ và nén ảnh chụp từ camera điện thoại để upload nhanh và ổn định hơn.
 */
async function compressImageFile(file: File, targetName: string): Promise<File> {
  if (typeof createImageBitmap === 'undefined' && typeof Image === 'undefined') {
    return file
  }

  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = (err) => reject(err)
      el.src = url
    })

    const longestSide = Math.max(img.naturalWidth, img.naturalHeight)
    if (longestSide <= MAX_IMAGE_DIMENSION && file.size <= 1.2 * 1024 * 1024) {
      return file
    }

    const scale = Math.min(1, MAX_IMAGE_DIMENSION / longestSide)
    const targetWidth = Math.max(1, Math.round(img.naturalWidth * scale))
    const targetHeight = Math.max(1, Math.round(img.naturalHeight * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetWidth
    canvas.height = targetHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return file

    ctx.drawImage(img, 0, 0, targetWidth, targetHeight)

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), 'image/jpeg', JPEG_QUALITY)
    )
    if (!blob) return file

    return new File([blob], targetName, { type: 'image/jpeg' })
  } catch {
    return file
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * Thành phần chụp hoặc chọn ảnh bìa sách tối ưu cho điện thoại (fullscreen viewfinder + luồng chụp 2 mặt liên hoàn).
 */
export function BookPhotoCapture({
  variant,
  onAnalyze,
  loading = false,
}: BookPhotoCaptureProps) {
  const [frontFile, setFrontFile] = useState<File | null>(null)
  const [backFile, setBackFile] = useState<File | null>(null)
  const [frontPreview, setFrontPreview] = useState<string | null>(null)
  const [backPreview, setBackPreview] = useState<string | null>(null)

  const [cameraTarget, setCameraTarget] = useState<CaptureSlot | null>(null)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [torchSupported, setTorchSupported] = useState(false)
  const [torchEnabled, setTorchEnabled] = useState(false)
  const [justCapturedSlot, setJustCapturedSlot] = useState<CaptureSlot | null>(
    null
  )

  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const frontCameraInputRef = useRef<HTMLInputElement>(null)
  const backCameraInputRef = useRef<HTMLInputElement>(null)
  const frontGalleryInputRef = useRef<HTMLInputElement>(null)
  const backGalleryInputRef = useRef<HTMLInputElement>(null)

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setTorchSupported(false)
    setTorchEnabled(false)
    setJustCapturedSlot(null)
    setCameraTarget(null)
  }

  useEffect(() => {
    return () => {
      stopStream()
      if (frontPreview) URL.revokeObjectURL(frontPreview)
      if (backPreview) URL.revokeObjectURL(backPreview)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const assignFile = (slot: CaptureSlot, file: File | null) => {
    if (slot === 'front') {
      if (frontPreview) URL.revokeObjectURL(frontPreview)
      setFrontFile(file)
      setFrontPreview(file ? URL.createObjectURL(file) : null)
    } else {
      if (backPreview) URL.revokeObjectURL(backPreview)
      setBackFile(file)
      setBackPreview(file ? URL.createObjectURL(file) : null)
    }
  }

  const openCameraFor = async (slot: CaptureSlot) => {
    setCameraError(null)
    setJustCapturedSlot(null)

    if (
      typeof window !== 'undefined' &&
      !window.isSecureContext &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1'
    ) {
      setCameraError(
        'Trình duyệt yêu cầu HTTPS để mở Camera trực tiếp qua mạng LAN. Trên điện thoại, bạn hãy bấm "Camera máy" bên dưới để chụp bằng ứng dụng Camera gốc.'
      )
      return
    }

    // Nếu đã có stream đang mở (chuyển từ mặt trước sang mặt sau), tái sử dụng luôn
    if (streamRef.current) {
      setCameraTarget(slot)
      return
    }

    try {
      let stream: MediaStream
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        })
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        })
      }

      streamRef.current = stream

      // Kiểm tra xem camera có hỗ trợ đèn flash (torch) không
      const videoTrack = stream.getVideoTracks()[0]
      if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
        const capabilities = videoTrack.getCapabilities() as MediaTrackCapabilities & {
          torch?: boolean
        }
        setTorchSupported(Boolean(capabilities.torch))
      }

      setCameraTarget(slot)
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
        }
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      setCameraError(
        msg.includes('Permission') || msg.includes('NotAllowedError')
          ? 'Chưa được cấp quyền Camera trên trình duyệt. Bạn vẫn có thể bấm "Camera máy" hoặc "Thư viện".'
          : `Không thể mở Camera trực tiếp: ${msg}`
      )
    }
  }

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0]
    if (!track || !torchSupported) return
    const nextState = !torchEnabled
    try {
      await track.applyConstraints({
        advanced: [{ torch: nextState } as MediaTrackConstraintSet],
      })
      setTorchEnabled(nextState)
    } catch {
      // Bỏ qua nếu thiết bị không cho bật đèn flash qua WebRTC
    }
  }

  const capturePhoto = () => {
    const video = videoRef.current
    if (!video || !cameraTarget) return

    const width = video.videoWidth || 1280
    const height = video.videoHeight || 720
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height

    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0, width, height)

    canvas.toBlob(
      (blob) => {
        if (!blob) return
        const capturedSlot = cameraTarget
        const file = new File([blob], `book-${capturedSlot}.jpg`, {
          type: 'image/jpeg',
        })
        assignFile(capturedSlot, file)
        setJustCapturedSlot(capturedSlot)
      },
      'image/jpeg',
      0.92
    )
  }

  const handleFileChange = async (
    slot: CaptureSlot,
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const rawFile = e.target.files?.[0] ?? null
    e.target.value = ''
    if (!rawFile) return

    const optimized = await compressImageFile(rawFile, `book-${slot}.jpg`)
    assignFile(slot, optimized)
  }

  const handleAnalyzeFromFullscreen = () => {
    if (!frontFile) return
    stopStream()
    void onAnalyze(frontFile, backFile)
  }

  const activePreviewInModal =
    justCapturedSlot === 'front'
      ? frontPreview
      : justCapturedSlot === 'back'
        ? backPreview
        : null

  const renderSlotCard = (
    slot: CaptureSlot,
    title: string,
    hint: string,
    cameraInputRef: React.RefObject<HTMLInputElement | null>,
    galleryInputRef: React.RefObject<HTMLInputElement | null>
  ) => {
    const preview = slot === 'front' ? frontPreview : backPreview

    return (
      <div className="border border-[#D9DDE3] dark:border-[#2D3744] rounded-xl p-3 space-y-2.5 bg-[#F9FAFB] dark:bg-[#1F2933]/60 flex flex-col">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] truncate">
              {title}
            </div>
            <div className="text-[11px] text-[#5B6472] dark:text-[#9CA3AF] truncate">
              {hint}
            </div>
          </div>
          {preview && (
            <button
              type="button"
              onClick={() => assignFile(slot, null)}
              className="text-xs font-medium text-[#DC2626] hover:underline shrink-0 px-1.5 py-0.5"
            >
              Xóa
            </button>
          )}
        </div>

        {/* Khung xem trước ảnh tỷ lệ 3:4 giống bìa sách, chạm vào để mở camera */}
        {preview ? (
          <div className="relative rounded-lg overflow-hidden border border-[#E5E7EB] dark:border-[#2D3744] bg-black/5 aspect-[3/4] max-h-60 w-full flex items-center justify-center">
            <img
              src={preview}
              alt={title}
              className="w-full h-full object-contain"
            />
            <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#007A55] text-white text-[10px] font-semibold shadow">
              <CheckIcon className="w-3 h-3" />
              Đã có ảnh
            </span>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void openCameraFor(slot)}
            disabled={loading}
            className="w-full aspect-[3/4] max-h-52 rounded-lg border-2 border-dashed border-[#CBD5E1] dark:border-[#374151] bg-white dark:bg-[#181F26] hover:border-[#007A55] hover:bg-[#EBF5F1]/40 transition-colors flex flex-col items-center justify-center gap-2 p-3 text-center"
          >
            <span className="w-11 h-11 rounded-full bg-[#EBF5F1] dark:bg-[#007A55]/20 text-[#007A55] flex items-center justify-center">
              <CameraIcon className="w-6 h-6" />
            </span>
            <span className="text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]">
              Chạm để chụp {slot === 'front' ? 'bìa trước' : 'bìa sau'}
            </span>
            <span className="text-[11px] text-[#5B6472] dark:text-[#9CA3AF]">
              Mở khung ngắm toàn màn hình
            </span>
          </button>
        )}

        {/* Input ẩn: Camera gốc của điện thoại (capture="environment") và Thư viện ảnh */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => void handleFileChange(slot, e)}
          className="hidden"
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => void handleFileChange(slot, e)}
          className="hidden"
        />

        {/* Các nút thao tác phụ thân thiện ngón tay trên điện thoại */}
        <div className="grid grid-cols-2 gap-1.5 mt-auto pt-1">
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            disabled={loading}
            className="min-h-[40px] px-2.5 rounded-lg text-xs font-semibold bg-[#111827] dark:bg-[#374151] text-white hover:bg-[#1F2937] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-1.5"
          >
            <CameraIcon className="w-3.5 h-3.5 shrink-0" />
            <span>Camera máy</span>
          </button>
          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            disabled={loading}
            className="min-h-[40px] px-2.5 rounded-lg text-xs font-medium border border-[#D9DDE3] dark:border-[#374151] bg-white dark:bg-[#181F26] text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F3F4F6] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-1.5"
          >
            <ImageIcon className="w-3.5 h-3.5 shrink-0" />
            <span>Thư viện</span>
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-white dark:bg-[#181F26] border border-[#D9DDE3] dark:border-[#2D3744] rounded-xl p-3.5 sm:p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-semibold text-[#111827] dark:text-[#F3F4F6]">
            {variant === 'single'
              ? 'Chụp bìa sách (1 mặt) để tìm nhanh'
              : 'Chụp 2 mặt bìa sách để thêm vào kho'}
          </h3>
          <p className="text-xs text-[#5B6472] dark:text-[#9CA3AF] mt-0.5">
            {variant === 'single'
              ? 'Chạm vào khung bên dưới để mở camera toàn màn hình hoặc dùng Camera máy.'
              : 'Chụp lần lượt Mặt trước (tên sách) → Mặt sau (mã ISBN, NXB) để AI tự điền.'}
          </p>
        </div>
      </div>

      {/* Nút mở nhanh luồng chụp trên điện thoại */}
      <button
        type="button"
        onClick={() => void openCameraFor(frontFile && variant === 'double' && !backFile ? 'back' : 'front')}
        disabled={loading}
        className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#111827] dark:bg-[#007A55] text-white font-semibold text-sm hover:opacity-95 active:scale-[0.99] disabled:opacity-50 transition-all inline-flex items-center justify-center gap-2 shadow-sm sm:hidden"
      >
        <CameraIcon className="w-5 h-5" />
        <span>
          {!frontFile
            ? 'Mở Camera chụp bìa trước'
            : variant === 'double' && !backFile
              ? 'Chụp tiếp bìa sau'
              : 'Chụp lại bằng Camera'}
        </span>
      </button>

      {cameraError && (
        <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E] space-y-2">
          <div>{cameraError}</div>
          <button
            type="button"
            onClick={() => frontCameraInputRef.current?.click()}
            className="px-3 py-1.5 rounded-lg bg-[#92400E] text-white font-semibold text-xs inline-flex items-center gap-1.5"
          >
            <CameraIcon className="w-3.5 h-3.5" />
            Mở Camera máy ngay
          </button>
        </div>
      )}

      {/* Lưới 2 cột trên điện thoại cho chế độ 2 mặt để nhìn gọn trong 1 màn hình */}
      <div
        className={`grid gap-2.5 sm:gap-3 ${
          variant === 'double' ? 'grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {renderSlotCard(
          'front',
          'Mặt trước (Bìa chính)',
          'Tên sách, tác giả',
          frontCameraInputRef,
          frontGalleryInputRef
        )}
        {variant === 'double' &&
          renderSlotCard(
            'back',
            'Mặt sau (Tùy chọn)',
            'Mã ISBN, NXB, tóm tắt',
            backCameraInputRef,
            backGalleryInputRef
          )}
      </div>

      <button
        type="button"
        disabled={!frontFile || loading}
        onClick={() => frontFile && void onAnalyze(frontFile, backFile)}
        className="w-full min-h-[48px] py-3 px-4 rounded-xl text-sm font-semibold bg-[#007A55] text-white hover:bg-[#006647] active:scale-[0.99] disabled:opacity-45 transition-all inline-flex items-center justify-center gap-2 shadow-sm"
      >
        <SparklesIcon className="w-4 h-4" />
        <span>
          {loading
            ? 'AI đang đọc thông tin từ ảnh...'
            : variant === 'single'
              ? 'Tìm sách từ ảnh bìa'
              : 'Đọc thông tin sách từ ảnh'}
        </span>
      </button>

      {/* Fullscreen Camera Viewfinder Modal tối ưu thao tác một tay trên điện thoại */}
      {cameraTarget && (
        <div className="fixed inset-0 z-50 bg-black text-white flex flex-col justify-between h-[100dvh] select-none">
          {/* Thanh điều khiển phía trên */}
          <div className="relative z-10 flex items-center justify-between px-4 pt-3 pb-2 bg-gradient-to-b from-black/80 to-transparent">
            <button
              type="button"
              onClick={stopStream}
              className="w-10 h-10 rounded-full bg-black/50 backdrop-blur flex items-center justify-center text-white hover:bg-black/70"
              aria-label="Đóng camera"
            >
              <CloseIcon className="w-5 h-5" />
            </button>

            <div className="text-center">
              <div className="text-xs font-semibold tracking-wide uppercase text-emerald-400">
                {variant === 'double'
                  ? cameraTarget === 'front'
                    ? 'Bước 1/2 · Bìa trước'
                    : 'Bước 2/2 · Bìa sau'
                  : 'Chụp bìa sách'}
              </div>
              <div className="text-xs text-white/80">
                {cameraTarget === 'front'
                  ? 'Canh tên sách & tác giả vào khung'
                  : 'Canh mã ISBN & tóm tắt vào khung'}
              </div>
            </div>

            {torchSupported ? (
              <button
                type="button"
                onClick={() => void toggleTorch()}
                className={`w-10 h-10 rounded-full backdrop-blur flex items-center justify-center transition-colors ${
                  torchEnabled
                    ? 'bg-amber-400 text-black'
                    : 'bg-black/50 text-white hover:bg-black/70'
                }`}
                aria-label="Bật tắt đèn flash"
              >
                <FlashIcon className="w-5 h-5" />
              </button>
            ) : (
              <div className="w-10 h-10" />
            )}
          </div>

          {/* Vùng hiển thị Camera hoặc ảnh vừa chụp */}
          <div className="relative flex-1 flex items-center justify-center overflow-hidden">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${
                justCapturedSlot ? 'hidden' : 'block'
              }`}
            />

            {/* Khung căn lề bìa sách ở giữa màn hình */}
            {!justCapturedSlot && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
                <div className="w-full max-w-[320px] aspect-[3/4] rounded-2xl border-2 border-white/50 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)] relative">
                  <span className="absolute -top-0.5 -left-0.5 w-7 h-7 border-t-4 border-l-4 border-emerald-400 rounded-tl-xl" />
                  <span className="absolute -top-0.5 -right-0.5 w-7 h-7 border-t-4 border-r-4 border-emerald-400 rounded-tr-xl" />
                  <span className="absolute -bottom-0.5 -left-0.5 w-7 h-7 border-b-4 border-l-4 border-emerald-400 rounded-bl-xl" />
                  <span className="absolute -bottom-0.5 -right-0.5 w-7 h-7 border-b-4 border-r-4 border-emerald-400 rounded-br-xl" />
                </div>
              </div>
            )}

            {/* Xem lại ngay ảnh vừa chụp */}
            {justCapturedSlot && activePreviewInModal && (
              <div className="w-full h-full flex items-center justify-center p-4 bg-black">
                <img
                  src={activePreviewInModal}
                  alt="Ảnh vừa chụp"
                  className="max-h-full max-w-full object-contain rounded-xl border border-white/20"
                />
              </div>
            )}
          </div>

          {/* Thanh điều khiển phía dưới (vùng ngón tay cái) */}
          <div className="relative z-10 px-4 pt-3 pb-6 bg-gradient-to-t from-black/90 via-black/75 to-transparent">
            {!justCapturedSlot ? (
              <div className="flex items-center justify-around max-w-sm mx-auto">
                <button
                  type="button"
                  onClick={() => {
                    const targetRef =
                      cameraTarget === 'front'
                        ? frontGalleryInputRef
                        : backGalleryInputRef
                    stopStream()
                    targetRef.current?.click()
                  }}
                  className="flex flex-col items-center gap-1 text-xs text-white/85 hover:text-white min-w-[64px]"
                >
                  <span className="w-11 h-11 rounded-full bg-white/15 flex items-center justify-center">
                    <ImageIcon className="w-5 h-5" />
                  </span>
                  <span>Thư viện</span>
                </button>

                {/* Nút chụp lớn kiểu camera điện thoại */}
                <button
                  type="button"
                  onClick={capturePhoto}
                  aria-label="Chụp ảnh"
                  className="w-[74px] h-[74px] rounded-full border-4 border-white p-1 flex items-center justify-center active:scale-95 transition-transform"
                >
                  <span className="w-full h-full rounded-full bg-white block" />
                </button>

                {variant === 'double' ? (
                  <button
                    type="button"
                    onClick={() =>
                      setCameraTarget(
                        cameraTarget === 'front' ? 'back' : 'front'
                      )
                    }
                    className="flex flex-col items-center gap-1 text-xs text-white/85 hover:text-white min-w-[64px]"
                  >
                    <span className="w-11 h-11 rounded-full bg-white/15 flex items-center justify-center font-semibold">
                      {cameraTarget === 'front' ? 'Sau' : 'Trước'}
                    </span>
                    <span>Đổi mặt</span>
                  </button>
                ) : (
                  <div className="min-w-[64px]" />
                )}
              </div>
            ) : (
              <div className="max-w-md mx-auto flex flex-col gap-2">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setJustCapturedSlot(null)}
                    className="flex-1 min-h-[46px] px-3 rounded-xl bg-white/15 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <RefreshIcon className="w-4 h-4" />
                    <span>Chụp lại</span>
                  </button>

                  {variant === 'double' && justCapturedSlot === 'front' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setJustCapturedSlot(null)
                        setCameraTarget('back')
                      }}
                      className="flex-[1.5] min-h-[46px] px-4 rounded-xl bg-[#007A55] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <CameraIcon className="w-4 h-4" />
                      <span>Chụp tiếp Mặt sau →</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleAnalyzeFromFullscreen}
                      className="flex-[1.5] min-h-[46px] px-4 rounded-xl bg-[#007A55] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <SparklesIcon className="w-4 h-4" />
                      <span>
                        {variant === 'single'
                          ? 'Tìm sách ngay'
                          : 'Đọc thông tin AI'}
                      </span>
                    </button>
                  )}
                </div>

                {variant === 'double' && justCapturedSlot === 'front' && (
                  <button
                    type="button"
                    onClick={handleAnalyzeFromFullscreen}
                    className="w-full py-2 text-xs font-medium text-white/80 hover:text-white underline"
                  >
                    Bỏ qua mặt sau, đọc thông tin chỉ từ mặt trước
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

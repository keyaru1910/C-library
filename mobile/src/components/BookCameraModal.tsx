import { useRef, useState } from 'react'
import {
  ActivityIndicator,
  Image,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { Ionicons } from '@expo/vector-icons'

export type CaptureSide = 'front' | 'back'

interface BookCameraModalProps {
  visible: boolean
  mode: 'single' | 'double'
  initialSide: CaptureSide
  onClose: () => void
  onPickFromGallery: (side: CaptureSide) => void
  onCapturedComplete: (frontUri: string, backUri?: string | null) => void
}

/**
 * Màn hình Camera toàn màn hình chuyên chụp bìa sách (1 mặt hoặc 2 mặt liên hoàn).
 */
export function BookCameraModal({
  visible,
  mode,
  initialSide,
  onClose,
  onPickFromGallery,
  onCapturedComplete,
}: BookCameraModalProps) {
  const [permission, requestPermission] = useCameraPermissions()
  const cameraRef = useRef<CameraView>(null)

  const [currentSide, setCurrentSide] = useState<CaptureSide>(initialSide)
  const [torchEnabled, setTorchEnabled] = useState(false)
  const [takingPhoto, setTakingPhoto] = useState(false)

  const [frontPhotoUri, setFrontPhotoUri] = useState<string | null>(null)
  const [backPhotoUri, setBackPhotoUri] = useState<string | null>(null)
  const [previewUri, setPreviewUri] = useState<string | null>(null)

  const resetModalState = (side: CaptureSide) => {
    setCurrentSide(side)
    setPreviewUri(null)
    setTorchEnabled(false)
    if (side === 'front') {
      setFrontPhotoUri(null)
      setBackPhotoUri(null)
    }
  }

  const handleClose = () => {
    setTorchEnabled(false)
    setPreviewUri(null)
    onClose()
  }

  const handleTakePicture = async () => {
    if (!cameraRef.current || takingPhoto) return
    setTakingPhoto(true)
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.85,
      })
      if (!photo?.uri) return

      if (currentSide === 'front') {
        setFrontPhotoUri(photo.uri)
      } else {
        setBackPhotoUri(photo.uri)
      }
      setPreviewUri(photo.uri)
    } finally {
      setTakingPhoto(false)
    }
  }

  const handleContinueToBack = () => {
    setPreviewUri(null)
    setCurrentSide('back')
  }

  const handleFinishAndAnalyze = () => {
    const finalFront = frontPhotoUri
    if (!finalFront) return
    const finalBack = mode === 'double' ? backPhotoUri : null
    setTorchEnabled(false)
    setPreviewUri(null)
    onCapturedComplete(finalFront, finalBack)
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onShow={() => resetModalState(initialSide)}
      onRequestClose={handleClose}
    >
      <SafeAreaView style={styles.container}>
        {!permission?.granted ? (
          <View style={styles.permissionBox}>
            <Ionicons name="camera-outline" size={56} color="#10B981" />
            <Text style={styles.permissionTitle}>
              Cấp quyền Camera để chụp sách
            </Text>
            <Text style={styles.permissionDesc}>
              Ứng dụng cần quyền sử dụng camera sau để chụp ảnh bìa sách và gửi
              AI nhận diện tên sách, tác giả, mã ISBN.
            </Text>
            <TouchableOpacity
              onPress={() => void requestPermission()}
              style={styles.permissionBtn}
            >
              <Text style={styles.permissionBtnText}>Cho phép Camera</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleClose} style={styles.cancelBtn}>
              <Text style={styles.cancelBtnText}>Đóng</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {/* Thanh điều khiển phía trên */}
            <View style={styles.topBar}>
              <TouchableOpacity
                onPress={handleClose}
                style={styles.iconCircleBtn}
                accessibilityLabel="Đóng camera"
              >
                <Ionicons name="close" size={24} color="#FFFFFF" />
              </TouchableOpacity>

              <View style={styles.topCenter}>
                <Text style={styles.stepLabel}>
                  {mode === 'double'
                    ? currentSide === 'front'
                      ? 'BƯỚC 1/2 · BÌA TRƯỚC'
                      : 'BƯỚC 2/2 · BÌA SAU'
                    : 'CHỤP BÌA SÁCH'}
                </Text>
                <Text style={styles.hintLabel}>
                  {currentSide === 'front'
                    ? 'Canh tên sách & tác giả vào trong khung'
                    : 'Canh mã ISBN & tóm tắt vào trong khung'}
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => setTorchEnabled((prev) => !prev)}
                style={[
                  styles.iconCircleBtn,
                  torchEnabled && styles.torchActiveBtn,
                ]}
                accessibilityLabel="Bật tắt đèn flash"
              >
                <Ionicons
                  name={torchEnabled ? 'flash' : 'flash-outline'}
                  size={22}
                  color={torchEnabled ? '#111827' : '#FFFFFF'}
                />
              </TouchableOpacity>
            </View>

            {/* Khung ngắm Camera hoặc Xem lại ảnh vừa chụp */}
            <View style={styles.cameraStage}>
              {previewUri ? (
                <Image
                  source={{ uri: previewUri }}
                  style={styles.previewImage}
                  resizeMode="contain"
                />
              ) : (
                <View style={styles.cameraWrapper}>
                  <CameraView
                    ref={cameraRef}
                    style={styles.cameraView}
                    facing="back"
                    enableTorch={torchEnabled}
                  />
                  {/* Khung định vị bìa sách tỷ lệ 3:4 */}
                  <View pointerEvents="none" style={styles.guideOverlay}>
                    <View style={styles.bookFrame}>
                      <View style={[styles.corner, styles.cornerTopLeft]} />
                      <View style={[styles.corner, styles.cornerTopRight]} />
                      <View style={[styles.corner, styles.cornerBottomLeft]} />
                      <View style={[styles.corner, styles.cornerBottomRight]} />
                    </View>
                  </View>
                </View>
              )}
            </View>

            {/* Thanh thao tác phía dưới (vùng ngón tay cái) */}
            <View style={styles.bottomBar}>
              {!previewUri ? (
                <View style={styles.shutterRow}>
                  <TouchableOpacity
                    onPress={() => {
                      handleClose()
                      onPickFromGallery(currentSide)
                    }}
                    style={styles.sideActionBtn}
                  >
                    <View style={styles.sideActionIcon}>
                      <Ionicons name="images-outline" size={22} color="#FFFFFF" />
                    </View>
                    <Text style={styles.sideActionText}>Thư viện</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => void handleTakePicture()}
                    disabled={takingPhoto}
                    style={styles.shutterOuter}
                    activeOpacity={0.8}
                  >
                    {takingPhoto ? (
                      <ActivityIndicator color="#111827" />
                    ) : (
                      <View style={styles.shutterInner} />
                    )}
                  </TouchableOpacity>

                  {mode === 'double' ? (
                    <TouchableOpacity
                      onPress={() =>
                        setCurrentSide(
                          currentSide === 'front' ? 'back' : 'front'
                        )
                      }
                      style={styles.sideActionBtn}
                    >
                      <View style={styles.sideActionIcon}>
                        <Ionicons
                          name="swap-horizontal"
                          size={22}
                          color="#FFFFFF"
                        />
                      </View>
                      <Text style={styles.sideActionText}>
                        {currentSide === 'front' ? 'Sang Sau' : 'Sang Trước'}
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={styles.sideActionBtn} />
                  )}
                </View>
              ) : (
                <View style={styles.confirmGroup}>
                  <View style={styles.confirmRow}>
                    <TouchableOpacity
                      onPress={() => setPreviewUri(null)}
                      style={styles.retakeBtn}
                    >
                      <Ionicons name="refresh" size={18} color="#FFFFFF" />
                      <Text style={styles.retakeBtnText}>Chụp lại</Text>
                    </TouchableOpacity>

                    {mode === 'double' && currentSide === 'front' ? (
                      <TouchableOpacity
                        onPress={handleContinueToBack}
                        style={styles.nextActionBtn}
                      >
                        <Ionicons name="camera" size={18} color="#FFFFFF" />
                        <Text style={styles.nextActionBtnText}>
                          Chụp tiếp Mặt sau →
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        onPress={handleFinishAndAnalyze}
                        style={styles.nextActionBtn}
                      >
                        <Ionicons name="sparkles" size={18} color="#FFFFFF" />
                        <Text style={styles.nextActionBtnText}>
                          {mode === 'single'
                            ? 'Tìm sách ngay'
                            : 'Đọc thông tin AI'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {mode === 'double' && currentSide === 'front' && (
                    <TouchableOpacity
                      onPress={handleFinishAndAnalyze}
                      style={styles.skipBackBtn}
                    >
                      <Text style={styles.skipBackText}>
                        Bỏ qua mặt sau, chỉ phân tích mặt trước
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>
          </>
        )}
      </SafeAreaView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  permissionBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 14,
  },
  permissionTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  permissionDesc: {
    fontSize: 14,
    color: '#D1D5DB',
    textAlign: 'center',
    lineHeight: 20,
  },
  permissionBtn: {
    marginTop: 8,
    backgroundColor: '#007A55',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
  },
  permissionBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  cancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  cancelBtnText: {
    color: '#9CA3AF',
    fontSize: 14,
    fontWeight: '600',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  iconCircleBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  torchActiveBtn: {
    backgroundColor: '#FBBF24',
  },
  topCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  stepLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#34D399',
    letterSpacing: 0.6,
  },
  hintLabel: {
    fontSize: 12,
    color: '#E5E7EB',
    marginTop: 2,
    textAlign: 'center',
  },
  cameraStage: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  cameraWrapper: {
    flex: 1,
    position: 'relative',
  },
  cameraView: {
    flex: 1,
  },
  guideOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  bookFrame: {
    width: '100%',
    maxWidth: 320,
    aspectRatio: 3 / 4,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.45)',
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderColor: '#34D399',
  },
  cornerTopLeft: {
    top: -2,
    left: -2,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderTopLeftRadius: 16,
  },
  cornerTopRight: {
    top: -2,
    right: -2,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderTopRightRadius: 16,
  },
  cornerBottomLeft: {
    bottom: -2,
    left: -2,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: 16,
  },
  cornerBottomRight: {
    bottom: -2,
    right: -2,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 16,
  },
  previewImage: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  bottomBar: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 20,
    backgroundColor: '#000000',
  },
  shutterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  sideActionBtn: {
    width: 68,
    alignItems: 'center',
    gap: 4,
  },
  sideActionIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideActionText: {
    fontSize: 11,
    color: '#E5E7EB',
    fontWeight: '600',
  },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  shutterInner: {
    width: '100%',
    height: '100%',
    borderRadius: 32,
    backgroundColor: '#FFFFFF',
  },
  confirmGroup: {
    gap: 10,
  },
  confirmRow: {
    flexDirection: 'row',
    gap: 10,
  },
  retakeBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  retakeBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  nextActionBtn: {
    flex: 1.5,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#007A55',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  nextActionBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  skipBackBtn: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  skipBackText: {
    color: '#D1D5DB',
    fontSize: 12,
    textDecorationLine: 'underline',
  },
})

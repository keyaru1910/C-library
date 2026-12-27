import type {
  CardStatus,
  CopyStatus,
  FineStatus,
  LoanItemStatus,
  ReaderType,
  ReservationStatus,
  UserRole,
} from '../types/library'

export interface StatusBadgeInfo {
  label: string
  className: string
  dotClassName: string
}

// Chuyển đổi vai trò tài khoản sang tiếng Việt
export function getRoleLabel(role?: UserRole | string): string {
  switch (role) {
    case 'ADMIN':
      return 'Quản trị viên'
    case 'LIBRARIAN':
      return 'Thủ thư'
    case 'MANAGEMENT':
      return 'Ban giám hiệu'
    case 'TEACHER':
      return 'Giáo viên'
    case 'STUDENT':
      return 'Học sinh'
    case 'MEMBER':
      return 'Thành viên'
    default:
      return role ?? 'Người dùng'
  }
}

// Chuyển đổi loại bạn đọc sang tiếng Việt
export function getReaderTypeLabel(type: ReaderType | string): string {
  switch (type) {
    case 'STUDENT':
      return 'Học sinh'
    case 'TEACHER':
      return 'Giáo viên'
    case 'STAFF':
      return 'Nhân viên'
    default:
      return type
  }
}

// Nhãn và màu sắc cho trạng thái thẻ bạn đọc
export function getCardStatusBadge(status: CardStatus | string): StatusBadgeInfo {
  switch (status) {
    case 'ACTIVE':
      return {
        label: 'Đang hoạt động',
        className: 'bg-[#EBF5F1] text-[#007A55] border border-[#BFE3D5]',
        dotClassName: 'bg-[#007A55]',
      }
    case 'LOCKED':
      return {
        label: 'Đã khóa',
        className: 'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]',
        dotClassName: 'bg-[#DC2626]',
      }
    case 'EXPIRED':
      return {
        label: 'Hết hạn',
        className: 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]',
        dotClassName: 'bg-[#D97706]',
      }
    default:
      return {
        label: status,
        className: 'bg-slate-100 text-slate-700 ring-1 ring-slate-500/20',
        dotClassName: 'bg-slate-400',
      }
  }
}

// Nhãn và màu sắc cho trạng thái bản sách vật lý
export function getCopyStatusBadge(status: CopyStatus | string): StatusBadgeInfo {
  switch (status) {
    case 'AVAILABLE':
      return {
        label: 'Sẵn sàng',
        className: 'bg-[#EBF5F1] text-[#007A55] border border-[#BFE3D5]',
        dotClassName: 'bg-[#007A55]',
      }
    case 'BORROWED':
      return {
        label: 'Đang mượn',
        className: 'bg-[#F3F4F6] text-[#111827] border border-[#D9DDE3]',
        dotClassName: 'bg-[#5B6472]',
      }
    case 'RESERVED':
      return {
        label: 'Đã đặt trước',
        className: 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]',
        dotClassName: 'bg-[#D97706]',
      }
    case 'LOST':
      return {
        label: 'Bị mất',
        className: 'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]',
        dotClassName: 'bg-[#DC2626]',
      }
    case 'DAMAGED':
      return {
        label: 'Hư hỏng',
        className: 'bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA]',
        dotClassName: 'bg-[#EA580C]',
      }
    case 'RETIRED':
      return {
        label: 'Ngừng lưu hành',
        className: 'bg-slate-100 text-slate-600 ring-1 ring-slate-500/20',
        dotClassName: 'bg-slate-400',
      }
    default:
      return {
        label: status,
        className: 'bg-slate-100 text-slate-700 ring-1 ring-slate-500/20',
        dotClassName: 'bg-slate-400',
      }
  }
}

// Nhãn và màu sắc cho trạng thái sách trong phiếu mượn
export function getLoanItemStatusBadge(
  status: LoanItemStatus | string
): StatusBadgeInfo {
  switch (status) {
    case 'PENDING_BORROW':
      return {
        label: 'Chờ duyệt mượn',
        className: 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]',
        dotClassName: 'bg-[#D97706]',
      }
    case 'BORROWED':
      return {
        label: 'Đang mượn',
        className: 'bg-[#F3F4F6] text-[#111827] border border-[#D9DDE3]',
        dotClassName: 'bg-[#5B6472]',
      }
    case 'RETURN_REQUESTED':
      return {
        label: 'Chờ xác nhận trả',
        className: 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]',
        dotClassName: 'bg-[#1D4ED8]',
      }
    case 'RETURNED':
      return {
        label: 'Đã trả',
        className: 'bg-[#EBF5F1] text-[#007A55] border border-[#BFE3D5]',
        dotClassName: 'bg-[#007A55]',
      }
    case 'OVERDUE':
      return {
        label: 'Quá hạn',
        className: 'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]',
        dotClassName: 'bg-[#DC2626]',
      }
    case 'REJECTED':
      return {
        label: 'Từ chối',
        className: 'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]',
        dotClassName: 'bg-[#DC2626]',
      }
    case 'LOST':
      return {
        label: 'Bị mất',
        className: 'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]',
        dotClassName: 'bg-[#DC2626]',
      }
    default:
      return {
        label: status,
        className: 'bg-slate-100 text-slate-700 ring-1 ring-slate-500/20',
        dotClassName: 'bg-slate-400',
      }
  }
}

// Nhãn và màu sắc cho trạng thái đặt trước sách
export function getReservationStatusBadge(
  status: ReservationStatus | string
): StatusBadgeInfo {
  switch (status) {
    case 'WAITING':
      return {
        label: 'Đang chờ',
        className: 'bg-amber-50 text-amber-700 ring-1 ring-amber-600/20',
        dotClassName: 'bg-amber-500',
      }
    case 'READY':
      return {
        label: 'Sẵn sàng nhận',
        className: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20',
        dotClassName: 'bg-emerald-500',
      }
    case 'FULFILLED':
      return {
        label: 'Đã nhận sách',
        className: 'bg-slate-100 text-slate-600 ring-1 ring-slate-500/20',
        dotClassName: 'bg-slate-400',
      }
    case 'CANCELLED':
      return {
        label: 'Đã hủy',
        className: 'bg-rose-50 text-rose-700 ring-1 ring-rose-600/20',
        dotClassName: 'bg-rose-500',
      }
    case 'EXPIRED':
      return {
        label: 'Hết hạn giữ',
        className: 'bg-slate-100 text-slate-600 ring-1 ring-slate-500/20',
        dotClassName: 'bg-slate-400',
      }
    default:
      return {
        label: status,
        className: 'bg-slate-100 text-slate-700 ring-1 ring-slate-500/20',
        dotClassName: 'bg-slate-400',
      }
  }
}

// Nhãn và màu sắc cho trạng thái khoản phạt
export function getFineStatusBadge(status: FineStatus | string): StatusBadgeInfo {
  switch (status) {
    case 'UNPAID':
      return {
        label: 'Chưa thanh toán',
        className: 'bg-rose-50 text-rose-700 ring-1 ring-rose-600/20',
        dotClassName: 'bg-rose-500',
      }
    case 'PAID':
      return {
        label: 'Đã thu tiền',
        className: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20',
        dotClassName: 'bg-emerald-500',
      }
    case 'WAIVED':
      return {
        label: 'Đã miễn giảm',
        className: 'bg-slate-100 text-slate-600 ring-1 ring-slate-500/20',
        dotClassName: 'bg-slate-400',
      }
    default:
      return {
        label: status,
        className: 'bg-slate-100 text-slate-700 ring-1 ring-slate-500/20',
        dotClassName: 'bg-slate-400',
      }
  }
}

// Chuyển đổi mã hành động nhật ký hệ thống sang tiếng Việt
export function getAuditActionLabel(action: string): string {
  const map: Record<string, string> = {
    LOAN_CREATE: 'Lập phiếu mượn',
    LOAN_RETURN: 'Trả sách',
    LOAN_RENEW: 'Gia hạn mượn',
    FINE_CREATE: 'Tạo khoản phạt',
    FINE_PAY: 'Thu tiền phạt',
    FINE_WAIVE: 'Miễn giảm phạt',
    RESERVATION_CREATE: 'Đặt trước sách',
    RESERVATION_READY: 'Báo sẵn sàng nhận',
    RESERVATION_FULFILL: 'Hoàn tất đặt trước',
    RESERVATION_CANCEL: 'Hủy đặt trước',
    BOOK_CREATE: 'Thêm đầu sách',
    BOOK_UPDATE: 'Cập nhật đầu sách',
    COPY_CREATE: 'Thêm bản sách',
    READER_CREATE: 'Thêm bạn đọc',
    CLASS_CREATE: 'Thêm lớp học',
  }
  return map[action] ?? action
}

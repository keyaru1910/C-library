import type { StatusBadgeInfo } from '../utils/labels'

interface StatusBadgeProps {
  badge: StatusBadgeInfo
}

// Hiển thị nhãn trạng thái gọn gàng cho bảng dữ liệu nghiệp vụ
export function StatusBadge({ badge }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] text-[13px] font-medium whitespace-nowrap ${badge.className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${badge.dotClassName}`} />
      {badge.label}
    </span>
  )
}

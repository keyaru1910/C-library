export type UserRole =
  | 'ADMIN'
  | 'LIBRARIAN'
  | 'TEACHER'
  | 'STUDENT'
  | 'MANAGEMENT'
  | 'MEMBER'

export interface AuthUser {
  username: string
  role: UserRole
}

export interface PageResponse<T> {
  content: T[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

export interface AuthorDto {
  id: number
  name: string
}

export interface CategoryDto {
  id: number
  name: string
  description?: string | null
}

export interface PublisherDto {
  id: number
  name: string
  address?: string | null
}

export interface CatalogBook {
  id: number
  isbn?: string | null
  title: string
  description?: string | null
  category?: CategoryDto | null
  publisher?: PublisherDto | null
  publishYear?: number | null
  shelfLocation?: string | null
  archived: boolean
  authors: AuthorDto[]
  totalCopies: number
  availableCopies: number
  createdAt: string
}

export interface IsbnLookupResponse {
  isbn: string
  existsInCatalog: boolean
  existingBook?: CatalogBook | null
  suggestedTitle?: string | null
  suggestedDescription?: string | null
  suggestedAuthors: string[]
  suggestedPublisher?: string | null
  suggestedPublishYear?: number | null
  source: 'CATALOG' | 'OPEN_LIBRARY' | 'GOOGLE_BOOKS' | 'NONE' | string
}

export interface BookImageAnalysisResponse {
  provider: 'GEMINI' | 'GROQ' | string
  title?: string | null
  authors: string[]
  publisher?: string | null
  publishYear?: number | null
  isbn?: string | null
  description?: string | null
  matchedBooks: CatalogBook[]
}

export type InventoryAuditStatus = 'IN_PROGRESS' | 'COMPLETED'
export type AuditItemMatchStatus = 'MISSING' | 'MATCHED' | 'UNEXPECTED'

export interface InventoryAuditItem {
  id: number
  copyId?: number | null
  barcode: string
  bookTitle?: string | null
  expectedShelf?: string | null
  matchStatus: AuditItemMatchStatus
  scannedAt?: string | null
  note?: string | null
}

export interface InventoryAuditSummary {
  matchedCount: number
  missingCount: number
  unexpectedCount: number
  totalExpected: number
}

export interface InventoryAudit {
  id: number
  auditCode: string
  shelfLocation?: string | null
  status: InventoryAuditStatus
  createdByUsername: string
  createdAt: string
  completedAt?: string | null
  summary: InventoryAuditSummary
  items: InventoryAuditItem[]
}

export type CopyStatus =
  | 'AVAILABLE'
  | 'BORROWED'
  | 'RESERVED'
  | 'LOST'
  | 'DAMAGED'
  | 'RETIRED'

export interface BookCopy {
  id: number
  bookId: number
  bookTitle: string
  bookIsbn?: string | null
  barcode: string
  status: CopyStatus
  conditionNote?: string | null
  acquiredDate?: string | null
  createdAt: string
}

export type ReaderType = 'STUDENT' | 'TEACHER' | 'STAFF'
export type CardStatus = 'ACTIVE' | 'LOCKED' | 'EXPIRED'

export interface SchoolClass {
  id: number
  name: string
  gradeLevel?: string | null
  academicYear: string
  active: boolean
  createdAt: string
}

export interface Reader {
  id: number
  readerCode: string
  fullName: string
  readerType: ReaderType
  classId?: number | null
  className?: string | null
  academicYear?: string | null
  email?: string | null
  phone?: string | null
  cardStatus: CardStatus
  createdAt: string
}

export type LoanItemStatus =
  | 'PENDING_BORROW'
  | 'BORROWED'
  | 'RETURN_REQUESTED'
  | 'RETURNED'
  | 'OVERDUE'
  | 'REJECTED'
  | 'LOST'

export interface LoanItem {
  id: number
  loanId: number
  loanCode: string
  copyId: number
  barcode: string
  bookId: number
  bookTitle: string
  dueDate?: string | null
  returnedAt?: string | null
  renewCount: number
  status: LoanItemStatus
  readerCode?: string
  readerName?: string
}

export interface Loan {
  id: number
  loanCode: string
  readerId: number
  readerCode: string
  readerName: string
  createdByUsername: string
  borrowedAt: string
  note?: string | null
  items: LoanItem[]
}

export type FineStatus = 'UNPAID' | 'PAID' | 'WAIVED'

export interface Fine {
  id: number
  readerId: number
  readerCode: string
  readerName: string
  loanItemId?: number | null
  amount: number
  reason: string
  status: FineStatus
  createdAt: string
  resolvedAt?: string | null
}

export type ReservationStatus =
  | 'WAITING'
  | 'READY'
  | 'FULFILLED'
  | 'CANCELLED'
  | 'EXPIRED'

export interface Reservation {
  id: number
  bookId: number
  bookTitle: string
  readerId: number
  readerCode: string
  readerName: string
  queuePosition: number
  status: ReservationStatus
  createdAt: string
  notifiedAt?: string | null
  expiresAt?: string | null
}

export interface AuditLog {
  id: number
  actorUsername: string
  action: string
  entityType: string
  entityId?: string | null
  detail?: string | null
  createdAt: string
}

export interface ReportSummary {
  totalTitles: number
  totalCopies: number
  availableCopies: number
  borrowedCopies: number
  totalReaders: number
  overdueItemsCount: number
  unpaidFinesTotal: number
}

export interface OverdueReportItem {
  loanItemId: number
  loanCode: string
  readerCode: string
  readerName: string
  className: string
  barcode: string
  bookTitle: string
  dueDate: string
  daysOverdue: number
}

export interface InventoryReportItem {
  bookId: number
  isbn?: string | null
  title: string
  shelfLocation?: string | null
  totalCopies: number
  availableCopies: number
  borrowedCopies: number
  lostOrDamagedCopies: number
}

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

export interface BookImageAnalysisResponse {
  provider: 'OPENAI' | 'GEMINI' | string
  title?: string | null
  authors: string[]
  publisher?: string | null
  publishYear?: number | null
  isbn?: string | null
  description?: string | null
  matchedBooks: CatalogBook[]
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

export interface PageResponse<T> {
  content: T[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export type LeaveTypeCode = 'VACATION' | 'SICK_LEAVE' | 'PERSONAL_DAY' | 'BEREAVEMENT';

export interface LeaveType {
  id: string;
  code: LeaveTypeCode;
  label: string;
  defaultAnnualDays: number;
}

export interface EmployeeSummary {
  id: string;
  fullName: string;
  email: string;
  department: string | null;
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  calendarDays: number;
  reason: string | null;
  status: LeaveStatus;
  managerComment: string | null;
  actionedAt: string | null;
  submittedAt: string;
}

export interface LeaveRequestWithEmployee extends LeaveRequest {
  employee: EmployeeSummary;
}

export interface LeaveBalance {
  leaveType: LeaveType;
  fiscalYear: number;
  annualAllowance: number;
  daysApproved: number;
  daysPending: number;
  daysRemaining: number;
}

export interface AuditEvent {
  id: string;
  entityType: string;
  entityId: string;
  oldState: string | null;
  newState: string;
  actorToken: string;
  ipAddress: string;
  traceId: string;
  occurredAt: string;
}

export interface PaginationCursor {
  nextCursor: string | null;
  hasMore: boolean;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: PaginationCursor;
}

export interface CalendarAbsence {
  employee: EmployeeSummary;
  startDate: string;
  endDate: string;
  leaveType: LeaveType;
}

export interface TeamCalendarResponse {
  year: number;
  month: number;
  absences: CalendarAbsence[];
}

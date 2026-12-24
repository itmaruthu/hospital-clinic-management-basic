import { useCallback } from 'react'
import { watchMembers } from '../../data/clinicRepo'
import {
  addEmployee,
  checkIn,
  markDay,
  setEmployeeLeft,
  setPayTerms,
  setStaffCanMarkAttendance,
  updateEmployee,
  watchCheckIns,
  watchEmployees,
  watchMonthAttendance,
  watchPayTerms,
  cancelPayslip,
  giveAdvance,
  payPayslip,
  watchAdvances,
  watchMyPayslips,
  watchPayslips,
  type AdvanceInput,
} from '../../data/staffRepo'
import type {
  Advance,
  AttendanceMonth,
  CheckIn,
  DayCode,
  Employee,
  EmployeeInput,
  Payslip,
  PayslipDraft,
  PayTerms,
} from '../../domain/staff'
import type { Member } from '../../domain/types'
import { db } from '../../lib/firebase'
import { useLive } from '../../lib/useLive'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { runWrite } from '../../lib/writes'
import { useClinic } from '../auth/AuthContext'

export function useEmployees() {
  const { clinic } = useClinic()
  return useLive<Employee[]>(db ? `${clinic.id}/employees` : null, (set) => watchEmployees(db!, clinic.id, set))
}

/** Owner only: pay terms by employee id. */
export function usePayTerms() {
  const { clinic, isOwner } = useClinic()
  return useLive<Record<string, PayTerms>>(db && isOwner ? `${clinic.id}/employeePay` : null, (set) => watchPayTerms(db!, clinic.id, set))
}

export function useMonthAttendance(month: string) {
  const { clinic } = useClinic()
  return useLive<Record<string, AttendanceMonth>>(db ? `${clinic.id}/attendance/${month}` : null, (set) =>
    watchMonthAttendance(db!, clinic.id, month, set),
  )
}

export function useCheckIns(from: string, to: string) {
  const { clinic } = useClinic()
  return useLive<CheckIn[]>(db ? `${clinic.id}/checkins/${from}/${to}` : null, (set) => watchCheckIns(db!, clinic.id, from, to, set))
}

/** Owner only. */
export function useAdvances() {
  const { clinic, isOwner } = useClinic()
  return useLive<Advance[]>(db && isOwner ? `${clinic.id}/advances` : null, (set) => watchAdvances(db!, clinic.id, set))
}

/** Owner: all payslips. Staff: their own. */
export function usePayslips() {
  const { clinic, isOwner, user } = useClinic()
  return useLive<Payslip[]>(db ? `${clinic.id}/payslips/${isOwner ? 'all' : user.uid}` : null, (set) =>
    isOwner ? watchPayslips(db!, clinic.id, set) : watchMyPayslips(db!, clinic.id, user.uid, set),
  )
}

export function useMembers() {
  const { clinic } = useClinic()
  return useLive<Member[]>(db ? `${clinic.id}/members` : null, (set) => watchMembers(db!, clinic.id, set))
}

/** Owners always; the desk unless the owner turned it off. */
export function useCanMarkAttendance() {
  const { clinic, isOwner } = useClinic()
  return isOwner || clinic.staffCanMarkAttendance !== false
}

export function useStaffActions() {
  const { clinic, actor, user } = useClinic()
  const online = useOnlineStatus()
  const w = useCallback(<T>(p: Promise<T>) => runWrite(p, online), [online])
  return {
    add: useCallback((input: EmployeeInput, pay?: PayTerms) => addEmployee(db!, clinic.id, actor, input, pay), [clinic.id, actor]),
    update: useCallback((e: Employee, input: EmployeeInput) => w(updateEmployee(db!, clinic.id, actor, e, input)), [clinic.id, actor, w]),
    setLeft: useCallback((e: Employee, leftOn: string) => w(setEmployeeLeft(db!, clinic.id, actor, e, leftOn)), [clinic.id, actor, w]),
    setPay: useCallback((e: Employee, pay: PayTerms) => w(setPayTerms(db!, clinic.id, actor, e, pay)), [clinic.id, actor, w]),
    mark: useCallback(
      (date: string, marks: { employeeId: string; code: DayCode | null }[]) => w(markDay(db!, clinic.id, actor, date, marks)),
      [clinic.id, actor, w],
    ),
    checkIn: useCallback(
      (employeeId: string, date: string) => w(checkIn(db!, clinic.id, user.uid, employeeId, date)),
      [clinic.id, user.uid, w],
    ),
    giveAdvance: useCallback((e: Employee, a: AdvanceInput) => w(giveAdvance(db!, clinic.id, actor, e, a)), [clinic.id, actor, w]),
    pay: useCallback((draft: PayslipDraft) => payPayslip(db!, clinic.id, actor, draft), [clinic.id, actor]),
    cancelPayslip: useCallback((p: Payslip, reason: string) => w(cancelPayslip(db!, clinic.id, actor, p, reason)), [clinic.id, actor, w]),
    setDeskCanMark: useCallback((allowed: boolean) => w(setStaffCanMarkAttendance(db!, clinic.id, actor, allowed)), [clinic.id, actor, w]),
  }
}

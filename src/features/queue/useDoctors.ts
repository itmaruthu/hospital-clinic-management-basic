import { useState } from 'react'
import { clinicDoctors, MAIN_DOCTOR, type Doctor } from '../../domain/doctors'
import { useClinic } from '../auth/AuthContext'
import { useFeatures } from '../plan/useFeatures'

/** The clinic's doctors (only the main one without Pro). */
export function useDoctors(): Doctor[] {
  const { clinic } = useClinic()
  const { pro } = useFeatures()
  return clinicDoctors(clinic, pro)
}

/**
 * Which doctor's queue this device is looking at, remembered on the device.
 * A doctor's own login starts on their own queue.
 */
export function useDoctorChoice(): [string, (id: string) => void, Doctor[]] {
  const { clinic, member } = useClinic()
  const doctors = useDoctors()
  const storageKey = `doctor:${clinic.id}`
  const [picked, setPicked] = useState<string>(() => member.doctorId || localStorage.getItem(storageKey) || MAIN_DOCTOR)
  const id = doctors.some((d) => d.id === picked) ? picked : MAIN_DOCTOR
  const set = (next: string) => {
    localStorage.setItem(storageKey, next)
    setPicked(next)
  }
  return [id, set, doctors]
}

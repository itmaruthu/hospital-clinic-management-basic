import { httpsCallable } from 'firebase/functions'
import { useEffect, useState, type FormEvent } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { APP_NAME, COMPANY, COPYRIGHT_YEAR } from '../../config/app'
import { checkSelfTokenInput } from '../../domain/selfToken'
import { functions } from '../../lib/firebase'
import { Button } from '../../ui/Button'
import { TextField } from '../../ui/Field'
import { Notice } from '../../ui/Notice'

interface PublicDoctor {
  id: string
  name: string
  qualification: string
  specialisation: string
  room: string
}
interface Info {
  clinicName: string
  session: string
  date: string
  doctors: PublicDoctor[]
}
interface Given {
  token: number
  again: boolean
  doctor: PublicDoctor
  session: string
  date: string
  name: string
}

/** Name, then qualification and specialisation, then room. */
function DoctorLines({ d, big = false }: { d: PublicDoctor; big?: boolean }) {
  const creds = [d.qualification, d.specialisation].filter(Boolean).join(' · ')
  return (
    <span className="block min-w-0">
      <span className={`block font-semibold ${big ? 'text-lg' : ''}`}>{d.name}</span>
      {creds && <span className="block text-sm text-stone-700">{creds}</span>}
      {d.room && <span className="block text-sm text-stone-600">{d.room}</span>}
    </span>
  )
}

/** Firebase's message for a refused call, which the function writes for patients. */
const messageOf = (e: unknown) =>
  e && typeof e === 'object' && 'message' in e && typeof e.message === 'string' && !/internal/i.test(e.message)
    ? e.message.replace(/^FirebaseError:\s*/, '')
    : 'Could not get a token. Check your internet, or ask at the reception.'

/** /t/:clinicId?c=…: a patient in the waiting room takes a token for themselves. */
export function SelfTokenPage() {
  const { clinicId = '' } = useParams()
  const [params] = useSearchParams()
  const code = params.get('c') ?? ''
  const storeKey = `selftoken:${clinicId}`
  const [info, setInfo] = useState<Info | null>(null)
  const [loadError, setLoadError] = useState('')
  const [given, setGiven] = useState<Given | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(storeKey) ?? 'null') as Given | null
    } catch {
      return null
    }
  })
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [doctorId, setDoctorId] = useState('')
  const [errors, setErrors] = useState<{ name?: string; phone?: string; doctor?: string }>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!functions) return
    httpsCallable<unknown, Info>(
      functions,
      'selfTokenInfo',
    )({ clinicId, code })
      // One doctor: theirs. More: the patient picks (no default, so nobody joins the wrong queue).
      .then((r) => {
        setInfo(r.data)
        if (r.data.doctors.length === 1) setDoctorId(r.data.doctors[0].id)
      })
      .catch((e: unknown) => setLoadError(messageOf(e)))
  }, [clinicId, code])

  // A token from an earlier session (or saved by an older version of this page) is no longer shown.
  const current = given?.doctor && info && given.date === info.date && given.session === info.session ? given : null

  async function submit(e: FormEvent) {
    e.preventDefault()
    const checked = checkSelfTokenInput(name, phone)
    const doctorError = doctorId ? undefined : 'Choose the doctor you want to see'
    setErrors({ ...checked.errors, doctor: doctorError })
    if (!checked.value || doctorError || !functions) return
    setBusy(true)
    setError('')
    try {
      const r = await httpsCallable<unknown, Omit<Given, 'name'>>(functions, 'selfToken')({ clinicId, code, ...checked.value, doctorId })
      const g = { ...r.data, name: checked.value.name }
      localStorage.setItem(storeKey, JSON.stringify(g))
      setGiven(g)
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto min-h-full max-w-md px-4 py-8">
      {info && <p className="text-center text-lg font-semibold text-brand-800">{info.clinicName}</p>}
      {loadError ? (
        <div className="mt-6">
          <Notice tone="error">{loadError}</Notice>
        </div>
      ) : !info ? (
        <p className="mt-10 text-center text-stone-600">Loading…</p>
      ) : current ? (
        <div className="mt-6 rounded-lg border border-stone-200 bg-white p-6 text-center" role="status">
          <h1 className="text-sm font-normal text-stone-600">{current.again ? 'You already have a token' : 'Your token'}</h1>
          <p className="my-2 text-7xl leading-none font-semibold text-brand-800 tabular-nums">{current.token}</p>
          <p className="font-medium">{current.name}</p>
          <p className="text-sm text-stone-600">{current.session} session</p>
          <div className="mt-4 rounded-lg bg-stone-50 px-4 py-3 text-left">
            <p className="text-xs font-medium tracking-wide text-stone-600 uppercase">Doctor</p>
            <DoctorLines d={current.doctor} />
          </div>
          <p className="mt-4 text-sm text-stone-700">Please wait. The reception will call your token.</p>
          <button type="button" className="mt-4 min-h-11 text-sm text-brand-700 underline" onClick={() => setGiven(null)}>
            Token for another person
          </button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="mt-6 space-y-4 rounded-lg border border-stone-200 bg-white p-5">
          <div>
            <h1 className="text-xl font-semibold">Get your token</h1>
            <p className="text-sm text-stone-600">{info.session} session</p>
          </div>
          {error && <Notice tone="error">{error}</Notice>}
          <TextField
            label="Patient's name"
            value={name}
            maxLength={80}
            autoComplete="name"
            onChange={(e) => {
              setName(e.target.value)
              setErrors((x) => ({ ...x, name: undefined }))
            }}
            error={errors.name}
          />
          <TextField
            label="Mobile number"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            value={phone}
            maxLength={14}
            onChange={(e) => {
              setPhone(e.target.value)
              setErrors((x) => ({ ...x, phone: undefined }))
            }}
            error={errors.phone}
          />
          {info.doctors.length > 1 ? (
            <fieldset aria-describedby={errors.doctor ? 'doctor-error' : undefined}>
              <legend className="mb-1 text-sm font-medium text-stone-700">Choose your doctor</legend>
              <div className="space-y-2">
                {info.doctors.map((d) => (
                  <label
                    key={d.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-3 ${doctorId === d.id ? 'border-brand-700 bg-brand-50' : errors.doctor ? 'border-red-400' : 'border-stone-300'}`}
                  >
                    <input
                      type="radio"
                      name="doctor"
                      value={d.id}
                      checked={doctorId === d.id}
                      onChange={() => {
                        setDoctorId(d.id)
                        setErrors((x) => ({ ...x, doctor: undefined }))
                      }}
                      className="mt-0.5 h-5 w-5 shrink-0 accent-brand-700"
                    />
                    <DoctorLines d={d} />
                  </label>
                ))}
              </div>
              {errors.doctor && (
                <p id="doctor-error" className="mt-1 text-sm text-red-700">
                  {errors.doctor}
                </p>
              )}
            </fieldset>
          ) : (
            info.doctors[0] && (
              <div className="rounded-lg bg-stone-50 px-4 py-3">
                <p className="text-xs font-medium tracking-wide text-stone-600 uppercase">Doctor</p>
                <DoctorLines d={info.doctors[0]} />
              </div>
            )
          )}
          <Button type="submit" full busy={busy}>
            Get token
          </Button>
          <p className="text-xs text-stone-600">Your name and number are shared only with this clinic, to call you and keep your record.</p>
        </form>
      )}
      <p className="mt-8 text-center text-xs text-stone-600">
        {APP_NAME} by {COMPANY.name} · © {COPYRIGHT_YEAR}
      </p>
    </main>
  )
}

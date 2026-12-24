import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SPECIALISATION_GROUPS, SPECIALISATIONS } from '../../domain/doctors'
import { DoctorForm } from './DoctorForm'

function setup(initial?: Parameters<typeof DoctorForm>[0]['initial']) {
  const onSave = vi.fn().mockResolvedValue(true)
  render(<DoctorForm initial={initial} others={['Dr. Priya Raman']} submitLabel="Add doctor" busy={false} onSave={onSave} />)
  return { onSave, user: userEvent.setup() }
}

describe('DoctorForm specialisation', () => {
  it('lists every specialisation, grouped, with Not set and Other', () => {
    setup()
    const select = screen.getByLabelText('Specialisation (optional)') as HTMLSelectElement
    const texts = Array.from(select.options).map((o) => o.text)
    expect(texts[0]).toBe('Not set')
    expect(texts.at(-1)).toBe('Other (type it)')
    expect(texts.slice(1, -1)).toEqual(SPECIALISATIONS)
    expect(Array.from(select.querySelectorAll('optgroup')).map((g) => g.label)).toEqual(SPECIALISATION_GROUPS.map((g) => g.group))
    expect(new Set(SPECIALISATIONS).size).toBe(SPECIALISATIONS.length)
  })

  it('saves a listed specialisation', async () => {
    const { onSave, user } = setup()
    await user.type(screen.getByLabelText("Doctor's name"), 'Dr. Arun Kumar')
    await user.selectOptions(screen.getByLabelText('Specialisation (optional)'), 'Cardiologist')
    await user.click(screen.getByRole('button', { name: 'Add doctor' }))
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ name: 'Dr. Arun Kumar', specialisation: 'Cardiologist' }))
  })

  it('asks to type the specialisation when Other is chosen', async () => {
    const { onSave, user } = setup()
    await user.type(screen.getByLabelText("Doctor's name"), 'Dr. Arun Kumar')
    await user.selectOptions(screen.getByLabelText('Specialisation (optional)'), 'Other (type it)')
    await user.click(screen.getByRole('button', { name: 'Add doctor' }))
    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByText('Type the specialisation, or choose Not set')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Other specialisation'), 'Sexologist')
    await user.click(screen.getByRole('button', { name: 'Add doctor' }))
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ specialisation: 'Sexologist' }))
  })

  it('opens an old, unlisted specialisation as Other with its text', () => {
    setup({ name: 'Dr. B', qualification: '', specialisation: 'Pain specialist', regNo: '', room: '' })
    expect((screen.getByLabelText('Specialisation (optional)') as HTMLSelectElement).value).toBe('__other')
    expect(screen.getByLabelText('Other specialisation')).toHaveValue('Pain specialist')
  })

  it('leaves the specialisation out when Not set', async () => {
    const { onSave, user } = setup()
    await user.type(screen.getByLabelText("Doctor's name"), 'Dr. C')
    await user.click(screen.getByRole('button', { name: 'Add doctor' }))
    expect(onSave.mock.calls[0][0].specialisation).toBeUndefined()
  })

  it('refuses the same name as another doctor', async () => {
    const { onSave, user } = setup()
    await user.type(screen.getByLabelText("Doctor's name"), 'dr. priya raman')
    await user.click(screen.getByRole('button', { name: 'Add doctor' }))
    expect(onSave).not.toHaveBeenCalled()
  })
})

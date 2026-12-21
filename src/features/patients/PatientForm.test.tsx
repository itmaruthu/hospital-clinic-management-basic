import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { EMPTY_PATIENT } from '../../domain/patients'
import { PatientForm } from './PatientForm'

function setup(initial = EMPTY_PATIENT) {
  const onSubmit = vi.fn()
  render(<PatientForm initial={initial} submitLabel="Register patient" onSubmit={onSubmit} />)
  return { onSubmit, user: userEvent.setup() }
}

describe('PatientForm', () => {
  it('requires a name and shows the error next to the field', async () => {
    const { onSubmit, user } = setup()
    await user.click(screen.getByRole('button', { name: 'Register patient' }))
    expect(screen.getByText("Enter the patient's name")).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('clears the error as soon as the name is typed', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Register patient' }))
    await user.type(screen.getByLabelText('Patient name'), 'R')
    expect(screen.queryByText("Enter the patient's name")).not.toBeInTheDocument()
  })

  it('accepts digits only in the phone field', async () => {
    const { user } = setup()
    const phone = screen.getByLabelText('Mobile number')
    await user.type(phone, '98a76-5 43210')
    expect(phone).toHaveValue('9876543210')
  })

  it('submits the filled form, with gender toggled on and off', async () => {
    const { onSubmit, user } = setup()
    await user.type(screen.getByLabelText('Mobile number'), '9876543210')
    await user.type(screen.getByLabelText('Patient name'), 'Lakshmi Devi')
    await user.type(screen.getByLabelText('Years'), '34')
    const female = screen.getByRole('radio', { name: 'Female' })
    await user.click(female)
    expect(female).toHaveAttribute('aria-checked', 'true')
    await user.click(screen.getByRole('radio', { name: 'Male' }))
    await user.type(screen.getByLabelText('Address / area (optional)'), 'Anna Nagar')
    await user.click(screen.getByRole('button', { name: 'Register patient' }))

    expect(onSubmit).toHaveBeenCalledWith(
      { name: 'Lakshmi Devi', phone: '9876543210', address: 'Anna Nagar', gender: 'male', ageYears: '34', ageMonths: '' },
      true,
    )
  })

  it('reports that age was not changed when editing other fields', async () => {
    const { onSubmit, user } = setup({ ...EMPTY_PATIENT, name: 'Ravi', phone: '9944556677', ageYears: '40' })
    await user.type(screen.getByLabelText('Address / area (optional)'), 'KK Nagar')
    await user.click(screen.getByRole('button', { name: 'Register patient' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ ageYears: '40' }), false)
  })

  it('rejects months above 11', async () => {
    const { onSubmit, user } = setup({ ...EMPTY_PATIENT, name: 'Baby', phone: '9944556677' })
    await user.type(screen.getByLabelText('Months'), '14')
    await user.click(screen.getByRole('button', { name: 'Register patient' }))
    expect(screen.getByText('Months must be 0–11')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('needs a mobile number as well as the name', async () => {
    const { onSubmit, user } = setup({ ...EMPTY_PATIENT, name: 'Ravi' })
    await user.click(screen.getByRole('button', { name: 'Register patient' }))
    expect(screen.getByText(/Enter the mobile number/)).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })
})

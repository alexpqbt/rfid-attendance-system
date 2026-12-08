import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { supabase } from '../supabaseClient'
import Devices from './Devices.jsx'

vi.mock('../supabaseClient')

const SECTION = { id: 'sec-1', code: 'CS101-A', name: 'Intro to Computing' }
const KEY = '0123456789abcdef0123456789abcdef0123456789abcdef'

describe('Devices', () => {
  let devices

  beforeEach(() => {
    devices = []
    supabase.__configure({
      tables: {
        sections: { data: [SECTION], error: null },
        devices: () => ({ data: devices, error: null }),
      },
      rpc: {
        create_device: ({ p_name, p_section_id }) => {
          devices = [{ id: 'dev-1', name: p_name, section_id: p_section_id, created_at: '2026-12-08T00:00:00Z' }]
          return { data: { id: 'dev-1', device_key: KEY }, error: null }
        },
      },
    })
  })

  it('selects explicit columns, never key_hash or *', async () => {
    render(<Devices />)
    await screen.findByText('No devices.')
    const selects = supabase.__queries
      .filter((q) => q.table === 'devices')
      .flatMap((q) => q.ops.filter(([m]) => m === 'select').map(([, cols]) => cols))
    expect(selects).toEqual(['id,name,section_id,created_at'])
  })

  it('shows the generated key once', async () => {
    const user = userEvent.setup()
    render(<Devices />)
    await screen.findByRole('option', { name: 'CS101-A — Intro to Computing' })

    await user.type(screen.getByLabelText('Device name'), 'Room 101 reader')
    await user.selectOptions(screen.getByLabelText('Section'), SECTION.id)
    await user.click(screen.getByRole('button', { name: 'Create' }))

    expect(supabase.rpc).toHaveBeenCalledWith('create_device', { p_name: 'Room 101 reader', p_section_id: SECTION.id })
    expect(await screen.findByTestId('device-key')).toHaveTextContent(KEY)
    expect(await screen.findByRole('cell', { name: 'Room 101 reader' })).toBeInTheDocument()
    expect(screen.getAllByText(KEY)).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByTestId('device-key')).not.toBeInTheDocument()
    expect(screen.queryByText(KEY)).not.toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'Room 101 reader' })).toBeInTheDocument()
  })

  it('shows an RPC error and no key', async () => {
    supabase.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'admin only' } })
    const user = userEvent.setup()
    render(<Devices />)
    await screen.findByRole('option', { name: 'CS101-A — Intro to Computing' })

    await user.type(screen.getByLabelText('Device name'), 'X')
    await user.selectOptions(screen.getByLabelText('Section'), SECTION.id)
    await user.click(screen.getByRole('button', { name: 'Create' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Permission denied.')
    expect(screen.queryByTestId('device-key')).not.toBeInTheDocument()
  })
})

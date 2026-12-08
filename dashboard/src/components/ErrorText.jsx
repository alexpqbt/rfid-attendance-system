import { errorMessage } from '../lib/errors.js'

export function ErrorText({ error }) {
  if (!error) return null
  return (
    <p role="alert" className="error">
      {typeof error === 'string' ? error : errorMessage(error)}
    </p>
  )
}

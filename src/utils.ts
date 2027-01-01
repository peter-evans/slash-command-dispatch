import * as core from '@actions/core'

export type RepoPermission =
  'admin' | 'maintain' | 'write' | 'triage' | 'read' | 'none'

export function getInputAsArray(
  name: string,
  options?: core.InputOptions
): string[] {
  return getStringAsArray(core.getInput(name, options))
}

export function getStringAsArray(str: string): string[] {
  return str
    .split(/[\n,]+/)
    .map(s => s.trim())
    .filter(x => x !== '')
}

// Puts a space inside '::' and '##[', so that the runner never takes the text
// for a workflow command. Use it for anything in the log that comes from
// somewhere else, such as comments.
export function escapeCommands(text: string): string {
  return text.replace(/:(?=:)|##(?=\[)/g, '$& ')
}

/* eslint-disable  @typescript-eslint/no-explicit-any */
// Octokit gives no message when it can't connect to any of a host's addresses.
// The reason for each address is in the AggregateError that caused the failure.
function isBlankConnectionError(
  error: any
): error is {request: {url: string}; cause?: any} {
  return error?.message === '' && !!error.request && !error.response
}

export function getErrorMessage(error: unknown): string {
  if (isBlankConnectionError(error)) {
    const reasons = error.cause?.cause?.errors?.map(e => e.message).join(', ')
    const message = `Failed to connect to ${error.request.url}`
    return reasons ? `${message}: ${reasons}` : message
  }
  if (error instanceof Error) return error.message
  return String(error)
}

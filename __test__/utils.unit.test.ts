import * as utils from '../lib/utils'

describe('getErrorMessage', () => {
  const url = 'https://ghe.example.com/api/v3/repos/octo/demo/dispatches'

  // Makes an error with the same properties as Octokit's RequestError
  const makeRequestError = (message: string, properties = {}) =>
    Object.assign(new Error(message), {request: {url}, ...properties})

  test('gives the URL and the reason for each address when a connection fails', async () => {
    const errors = [
      new Error('connect ECONNREFUSED ::1:443'),
      new Error('connect ECONNREFUSED 127.0.0.1:443')
    ]
    const error = makeRequestError('', {cause: {cause: {errors}}})
    expect(utils.getErrorMessage(error)).toEqual(
      `Failed to connect to ${url}: connect ECONNREFUSED ::1:443, connect ECONNREFUSED 127.0.0.1:443`
    )
  })

  test('gives only the URL when a connection fails without any reasons', async () => {
    const error = makeRequestError('')
    expect(utils.getErrorMessage(error)).toEqual(`Failed to connect to ${url}`)
  })

  test('does not change the message when a connection fails with one', async () => {
    const message = 'connect ECONNREFUSED 127.0.0.1:443'
    const error = makeRequestError(message)
    expect(utils.getErrorMessage(error)).toEqual(message)
  })

  test('does not report an empty error response as a failed connection', async () => {
    const error = makeRequestError('', {response: {status: 502}})
    expect(utils.getErrorMessage(error)).toEqual('')
  })
})

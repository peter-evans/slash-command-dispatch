import * as core from '@actions/core'
import {inspect} from 'util'
import {GitHubHelper} from '../lib/github-helper'

const token = 'my-secret-token'
const mockOctokit = {
  auth: jest.fn(() => Promise.resolve({token})),
  rest: {
    repos: {
      getCollaboratorPermissionLevel: jest.fn()
    }
  }
}
jest.mock('../lib/octokit-client', () => ({
  Octokit: jest.fn(() => mockOctokit)
}))

describe('getActorPermission', () => {
  const {getCollaboratorPermissionLevel} = mockOctokit.rest.repos
  const docsUrl =
    'https://docs.github.com/rest/collaborators/collaborators#get-repository-permissions-for-a-user'

  const getActorPermission = () =>
    new GitHubHelper(token).getActorPermission(
      {owner: 'octo', repo: 'demo'},
      'actor'
    )

  // Makes an error with the same properties as Octokit's RequestError
  const makeRequestError = (status: number, message: string) =>
    Object.assign(new Error(message), {status})

  test.each([
    ['admin', ['admin', 'maintain', 'push', 'triage', 'pull']],
    ['maintain', ['maintain', 'push', 'triage', 'pull']],
    ['write', ['push', 'triage', 'pull']],
    ['triage', ['triage', 'pull']],
    ['read', ['pull']],
    ['none', []]
  ])('returns "%s" for a user with that permission', async (level, granted) => {
    const permissions = {
      admin: granted.includes('admin'),
      maintain: granted.includes('maintain'),
      push: granted.includes('push'),
      triage: granted.includes('triage'),
      pull: granted.includes('pull')
    }
    getCollaboratorPermissionLevel.mockResolvedValue({
      data: {user: {permissions}}
    })
    expect(await getActorPermission()).toEqual(level)
  })

  test('returns "none" for an account that is not a user', async () => {
    getCollaboratorPermissionLevel.mockRejectedValue(
      makeRequestError(404, `Copilot is not a user - ${docsUrl}`)
    )
    expect(await getActorPermission()).toEqual('none')
  })

  test.each([
    ['the token cannot see the repository', 404, `Not Found - ${docsUrl}`],
    [
      'the token cannot read permissions',
      403,
      `Resource not accessible by personal access token - ${docsUrl}`
    ],
    ['the connection fails', 500, 'connect ECONNREFUSED 127.0.0.1:443']
  ])('throws the reason when %s', async (_, status, message) => {
    getCollaboratorPermissionLevel.mockRejectedValue(
      makeRequestError(status, message)
    )
    await expect(getActorPermission()).rejects.toThrow(new Error(message))
  })

  test('does not give away the token when an error includes it', async () => {
    const debug = jest.spyOn(core, 'debug')
    getCollaboratorPermissionLevel.mockRejectedValue(
      makeRequestError(500, `"token ${token}" is not valid`)
    )
    const error = await getActorPermission().catch(e => e)
    expect(error.message).toEqual('"token ***" is not valid')
    expect(inspect(error)).not.toContain(token)
    expect(inspect(debug.mock.calls)).not.toContain(token)
  })
})

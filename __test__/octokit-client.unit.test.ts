import {execFile} from 'child_process'
import {mkdtempSync, rmSync, writeFileSync} from 'fs'
import {createServer} from 'http'
import {AddressInfo} from 'net'
import {tmpdir} from 'os'
import {join} from 'path'
import {promisify} from 'util'

describe('octokit-client tests', () => {
  // This runs the build, because Jest can't import Octokit. It's an ES module.
  test('fails the run if the connection drops partway through a reply', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'slash-command-dispatch-'))
    const eventPath = join(dir, 'event.json')
    writeFileSync(
      eventPath,
      JSON.stringify({
        action: 'created',
        issue: {number: 1},
        comment: {id: 1, body: '/deploy'}
      })
    )
    const permission = JSON.stringify({
      permission: 'write',
      user: {login: 'actor', permissions: {push: true}}
    })
    const server = createServer((_, res) => {
      res.writeHead(200, {'Content-Type': 'application/json'})
      res.write(permission.slice(0, permission.length / 2), () => res.destroy())
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

    try {
      await expect(
        promisify(execFile)(
          process.execPath,
          [join(__dirname, '../dist/index.js')],
          {
            env: {
              GITHUB_ACTOR: 'actor',
              GITHUB_API_URL: url,
              GITHUB_EVENT_PATH: eventPath,
              GITHUB_REPOSITORY: 'octo/demo',
              INPUT_CONFIG: '[{"command": "deploy"}]',
              INPUT_TOKEN: 'my-secret-token'
            }
          }
        )
      ).rejects.toMatchObject({
        code: 1,
        stdout: expect.stringContaining(
          `::error::Failed to check the user's permission: Failed to read the reply from ${url}/repos/octo/demo/collaborators/actor/permission`
        )
      })
    } finally {
      server.close()
      rmSync(dir, {recursive: true})
    }
  })
})

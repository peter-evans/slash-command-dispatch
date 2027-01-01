import {execFile} from 'child_process'
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'fs'
import {createServer} from 'http'
import {AddressInfo} from 'net'
import {tmpdir} from 'os'
import {join} from 'path'

// These run the build, because importing main.ts runs the action.
describe('main tests', () => {
  const dir = mkdtempSync(join(tmpdir(), 'slash-command-dispatch-'))
  const eventPath = join(dir, 'event.json')
  const outputPath = join(dir, 'output')
  let dispatchReplies: number[]

  const server = createServer((req, res) => {
    const isDispatch = req.url?.endsWith('/dispatches')
    const status = isDispatch ? dispatchReplies.shift() || 500 : 200
    res.writeHead(status, {'Content-Type': 'application/json'})
    res.end(JSON.stringify({user: {permissions: {push: true}}}))
  })

  const runAction = (comment: string, replies: number[], output = outputPath) =>
    new Promise(resolve => {
      dispatchReplies = [...replies]
      writeFileSync(outputPath, '')
      writeFileSync(
        eventPath,
        JSON.stringify({
          action: 'created',
          issue: {number: 1},
          comment: {id: 1, body: comment}
        })
      )
      const env = {
        GITHUB_ACTOR: 'actor',
        GITHUB_API_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
        GITHUB_EVENT_PATH: eventPath,
        GITHUB_OUTPUT: output,
        GITHUB_REPOSITORY: 'octo/demo',
        INPUT_CONFIG: JSON.stringify([
          {command: 'deploy'},
          {command: 'deploy', repository: 'octo/other'},
          {command: 'release', permission: 'admin'}
        ]),
        INPUT_TOKEN: 'my-secret-token'
      }
      execFile(
        process.execPath,
        [join(__dirname, '../dist/index.js')],
        {env},
        (error, stdout) => resolve({exitCode: error?.code ?? 0, stdout})
      )
    })

  beforeAll(done => {
    server.listen(0, '127.0.0.1', done)
  })

  afterAll(() => {
    server.close()
    rmSync(dir, {recursive: true})
  })

  test.each([
    // Output, when, comment, GitHub's reply to each dispatch, exit code
    ['false', 'the command is not registered', '/unknown', [], 0],
    ['false', 'the user does not have permission', '/release', [], 0],
    ['true', 'every dispatch works', '/deploy', [204, 204], 0],
    ['false', 'the first dispatch fails', '/deploy', [404], 1],
    ['true', 'a later dispatch fails', '/deploy', [204, 404], 1]
  ])(
    'dispatched output is "%s" when %s',
    async (expected, _, comment, replies, exitCode) => {
      expect(await runAction(comment, replies)).toMatchObject({exitCode})
      expect(readFileSync(outputPath, 'utf8')).toMatch(
        new RegExp(`^dispatched<<(.+)\n${expected}\n\\1\n$`)
      )
      expect(dispatchReplies).toEqual([])
    }
  )

  test('dispatched output only causes a warning if it cannot be set', async () => {
    const missingPath = join(dir, 'missing')
    expect(await runAction('/deploy', [204, 204], missingPath)).toEqual({
      exitCode: 0,
      stdout: expect.stringContaining(
        `::warning::Failed to set the 'dispatched' output: Missing file at path: ${missingPath}`
      )
    })
  })

  test('an unknown command is logged as plain text', async () => {
    const comment = '/"text\r::warning::text ##[warning]text"'
    expect(await runAction(comment, [])).toEqual({
      exitCode: 0,
      stdout: expect.stringContaining(
        `Command '"text\r: :warning: :text ## [warning]text"' is not registered for dispatch.`
      )
    })
  })
})

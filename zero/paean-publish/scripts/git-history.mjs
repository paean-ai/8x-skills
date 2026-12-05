import { spawnSync } from 'node:child_process'
import { closeSync, mkdtempSync, openSync, readSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { multiFileLimits } from './creation-index.mjs'

const gitEnv = () => ({...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_'))), LC_ALL:'C', GIT_NO_LAZY_FETCH:'1'})
function command(dir, args, options = {}) {
  return spawnSync('git', ['--no-replace-objects', '--literal-pathspecs', '-c', 'core.hooksPath=/dev/null', '-C', dir, ...args], {
    encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: gitEnv(), ...options
  })
}
function git(dir, args, options) {
  const result = command(dir, args, options)
  if (result.error || result.status !== 0) throw Object.assign(Error('Could not prepare or verify project Git history (' + args[0] + ')'), { code: 'git_history_' + args[0] + '_failed' })
  return result.stdout.trimEnd()
}

// An external agent log has no reliable relationship to the caller's working tree.
export function sessionProject(file, project) {
  if (project) return realpathSync(project)
  const selected = realpathSync(file), cwd = realpathSync('.')
  if (path.basename(path.dirname(selected)) === '.clide') return path.dirname(path.dirname(selected))
  if (path.dirname(selected) === cwd) return cwd
}

export function inspectGit(project) {
  if (!project) return { status: 'no-project' }
  const directory = realpathSync(project)
  const root = command(directory, ['rev-parse', '--show-toplevel'])
  if (root.error?.code === 'ENOENT') return { status: 'git-unavailable' }
  if (root.status !== 0) {
    if (!root.error && root.stderr.includes('not a git repository')) return { status: 'no-repository' }
    throw Error('Cannot inspect Git repository')
  }
  const repo = realpathSync(root.stdout.trimEnd()), prefix = path.relative(repo, directory).split(path.sep).join('/')
  const head = command(repo, ['rev-parse', '--verify', '--quiet', 'HEAD^{commit}'])
  if (head.status === 1 && command(repo, ['symbolic-ref', '-q', 'HEAD']).status === 0) return { status: 'no-commits' }
  if (head.status !== 0) throw Error('Cannot resolve project Git HEAD')
  if (prefix && !git(repo, ['rev-list','--full-history','-1',head.stdout.trim(),'--',prefix])) return {status:'no-project-commits'}
  return { status: 'included', repo, prefix, head: head.stdout.trim(), scope: prefix ? 'project-subtree' : 'full-head' }
}

export const gitPartPath = (part, count) => count === 1 ? 'git/history.bundle' : 'git/history.bundle.part-' + String(part).padStart(4, '0')
export function checkGitHeader(bytes) {
  if (!/^# v[23] git bundle\n/.test(bytes.subarray(0,16).toString('latin1')) || bytes.indexOf('\n\nPACK') < 0) throw Error('Invalid Git bundle header')
}

// Project the path-limited history, including its merged branches. Git rewrites parent
// links across omitted revisions so the exported graph needs no unrelated trees or messages.
function projectedHead({repo, prefix, head}, bare) {
  const revisions = git(repo, ['rev-list', '--topo-order', '--reverse', '--parents', '--full-history', '--simplify-merges', head, '--', prefix])
  const projected = new Map()
  let tip
  for (const line of revisions.split('\n').filter(Boolean)) {
    const [commit, ...parents] = line.split(' ')
    const entry = git(repo, ['ls-tree', '-z', commit, '--', prefix])
    let tree
    if (entry) {
      tree = /^040000 tree ([a-f0-9]+)\t/.exec(entry)?.[1]
      // In earlier revisions the project path may have been a file or a symlink.
    }
    tree ||= git(bare, ['mktree'], {input:''})
    const timestamp = git(repo, ['show', '-s', '--format=%ct', commit]) + ' +0000'
    const env = { ...gitEnv(), GIT_AUTHOR_NAME: 'Project history', GIT_COMMITTER_NAME: 'Project history',
      GIT_AUTHOR_EMAIL: 'project@localhost', GIT_COMMITTER_EMAIL: 'project@localhost', GIT_AUTHOR_DATE: timestamp, GIT_COMMITTER_DATE: timestamp }
    const links = parents.flatMap(parent => {
      if (!projected.has(parent)) throw Error('Incomplete Git subtree ancestry')
      return ['-p', projected.get(parent)]
    })
    tip = git(bare, ['commit-tree', tree, ...links], {env, input:'Project revision ' + commit + '\n'})
    projected.set(commit, tip)
  }
  return tip
}

export function addGitFiles(history, add) {
  if (history?.status !== 'included') return
  const {repo, prefix, head} = history
  if (git(repo, ['rev-parse','--is-shallow-repository']) === 'true') throw Object.assign(Error('Fetch the complete project history or use --no-git'), {code:'git_history_is_shallow'})
  const temp = mkdtempSync(path.join(tmpdir(), 'paean-history-'))
  try {
    const bare = path.join(temp,'repo'), output = path.join(temp,'history.bundle')
    const format = git(repo, ['rev-parse','--show-object-format'])
    git(temp, ['init','--bare','--initial-branch=creation','--object-format='+format,bare])
    const objects = git(repo, ['rev-parse','--path-format=absolute','--git-path','objects'])
    if (objects.includes('\n')) throw Error('Unsupported Git object directory name')
    writeFileSync(path.join(bare,'objects/info/alternates'), objects+'\n')
    const tip = prefix ? projectedHead(history, bare) : head
    if (!tip) throw Error('Selected project has no reachable Git history')
    git(bare, ['update-ref','refs/heads/creation',tip])
    git(bare, ['-c','pack.threads=1','bundle','create',output,'refs/heads/creation','HEAD'])
    const size = statSync(output).size, count = Math.ceil(size / multiFileLimits.maxFileBytes)
    if (count > multiFileLimits.maxFiles || size > multiFileLimits.maxBytes) throw Error('Git history exceeds package limits')
    const fd = openSync(output,'r')
    try {
      for (let part=0; part<count; part++) {
        const offset = part * multiFileLimits.maxFileBytes, bytes = Buffer.allocUnsafe(Math.min(size-offset, multiFileLimits.maxFileBytes))
        let used=0
        while (used<bytes.length) {
          const n=readSync(fd,bytes,used,bytes.length-used,offset+used)
          if (!n) throw Error('Incomplete Git bundle')
          used+=n
        }
        if (part===0) checkGitHeader(bytes)
        add({id:'git-'+part,kind:'git',path:gitPartPath(part,count),part},bytes)
      }
    } finally {closeSync(fd)}
  } finally {rmSync(temp,{recursive:true,force:true})}
}

export function verifyRestoredGit(file) {
  const temp = mkdtempSync(path.join(tmpdir(), 'paean-verify-'))
  try {
    // bundle list-heads works outside a repository, including for SHA-256 bundles.
    const heads = git(temp,['bundle','list-heads',path.resolve(file)]).split('\n')
    const selected = heads.find(line => line.endsWith(' HEAD')) ?? heads.find(line => line.includes(' refs/heads/'))
    const match = /^([0-9a-f]{40}|[0-9a-f]{64}) (HEAD|refs\/heads\/.+)$/.exec(selected || '')
    if (!match) throw Error('Git bundle has no recoverable HEAD or branch')
    const [,oid,ref] = match
    git(temp,['init','--bare','--object-format='+(oid.length===64?'sha256':'sha1')])
    git(temp,['bundle','verify',path.resolve(file)])
    git(temp,['-c','protocol.allow=never','-c','protocol.file.allow=always','-c','fetch.fsckObjects=true','fetch','--no-tags','--no-recurse-submodules',path.resolve(file),ref])
    return oid
  } finally {rmSync(temp,{recursive:true,force:true})}
}

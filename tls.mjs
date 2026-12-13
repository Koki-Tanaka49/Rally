import { execFileSync } from 'node:child_process'
import { X509Certificate } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'

export function credentials(ip) {
  const dir = '.tls'
  if (!existsSync(dir)) {
    mkdirSync(dir, { mode: 0o700 })
    const run = (...args) => execFileSync('openssl', args, { cwd: dir })
    const req = [
      'req',
      '-new',
      '-newkey',
      'rsa:2048',
      '-noenc',
      '-sha256',
      '-quiet',
    ]
    try {
      run(
        ...req,
        '-x509',
        '-days',
        '30',
        '-subj',
        '/CN=Rally Local ' + ip,
        '-addext',
        'basicConstraints=critical,CA:TRUE,pathlen:0',
        '-addext',
        'keyUsage=critical,keyCertSign,cRLSign',
        '-keyout',
        'root.key',
        '-out',
        'root.pem',
      )
      run('x509', '-in', 'root.pem', '-outform', 'DER', '-out', 'Rally.cer')
      run(
        ...req,
        '-subj',
        '/CN=Rally',
        '-keyout',
        'server.key',
        '-out',
        'server.csr',
      )
      writeFileSync(
        dir + '/extensions',
        'basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\nsubjectAltName=IP:' +
          ip +
          '\n',
      )
      run(
        'x509',
        '-req',
        '-in',
        'server.csr',
        '-CA',
        'root.pem',
        '-CAkey',
        'root.key',
        '-days',
        '30',
        '-sha256',
        '-extfile',
        'extensions',
        '-out',
        'server.pem',
      )
    } finally {
      rmSync(dir + '/root.key', { force: true })
    }
  }
  const cert = readFileSync(dir + '/server.pem')
  const leaf = new X509Certificate(cert)
  if (!leaf.checkIP(ip) || Date.parse(leaf.validTo) <= Date.now()) {
    throw Error(
      'IP変更または期限切れです。READMEの手順で証明書を再発行してください。',
    )
  }
  return { cert, key: readFileSync(dir + '/server.key') }
}

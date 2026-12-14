// Run from /build inside the isolated production backend using its models.
import assert from 'node:assert/strict'
import { basename } from 'node:path'
import { accesses } from 'abrechnung-common/types.js'
import { connectDB, disconnectDB } from './dist/db.js'
import { genAuthenticatedLink } from './dist/helper.js'
import Project from './dist/models/project.js'
import User from './dist/models/user.js'
import { initializeBackendRuntime } from './dist/runtime.js'

assert.equal(process.env.MONGO_URL, 'mongodb://db:27017/abrechnung-docs')
try {
  await connectDB(false)
  await initializeBackendRuntime({ synchronize: false })
  const project = await Project.findOneAndUpdate({ identifier: '001' }, { name: 'Büroorganisation' }, { returnDocument: 'after' }).orFail()
  const access = Object.fromEntries(accesses.map((key) => [key, key === 'user' || key === 'inWork:expenseReport']))
  const sessions = {}
  for (const [index, path] of process.argv.slice(2).entries()) {
    for (const browser of ['firefox', 'chromium']) {
      const email = `demo-${index}-${browser}@example.org`
      await User.create({
        email,
        name: { givenName: 'Mara', familyName: 'Muster' },
        fk: { magiclogin: email },
        settings: { language: 'de', hasUserSetLanguage: true, showInstallBanner: false },
        projects: { assigned: [project._id] },
        access
      })
      sessions[`${basename(path, '.yaml')}-${browser}`] = await genAuthenticatedLink(
        { destination: email, redirect: '/user' },
        { expiresIn: '10m' }
      )
    }
  }
  process.stdout.write(JSON.stringify(sessions))
} finally {
  await disconnectDB()
}

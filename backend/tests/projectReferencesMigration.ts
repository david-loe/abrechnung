import { randomUUID } from 'node:crypto'
import test from 'ava'
import axios from 'axios'
import mongoose, { Types } from 'mongoose'
import defaultSettings from '../data/settings.js'
import { initDB } from '../db.js'
import ENV from '../env.js'
import { checkForMigrations } from '../migrations.js'

test('upgrading from 3.2.1 removes only orphaned user project IDs and is safe to retry', async (t) => {
  await mongoose.connect(ENV.MONGO_URL, { dbName: `project-migration-${randomUUID()}`, autoCreate: false, autoIndex: false })
  const oldAdapter = axios.defaults.adapter
  // Keep database initialization independent of the external lump sum service.
  axios.defaults.adapter = async (config) => ({ config, data: null, headers: {}, status: 204, statusText: 'No Content' })
  try {
    const projects = mongoose.connection.collection('projects')
    const users = mongoose.connection.collection('users')
    const settings = mongoose.connection.collection('settings')
    const first = new Types.ObjectId()
    const second = new Types.ObjectId()
    const missingAssigned = new Types.ObjectId()
    const missingSupervised = new Types.ObjectId()
    await projects.insertMany([
      { _id: first, identifier: 'first' },
      { _id: second, identifier: 'second' }
    ])
    await settings.insertOne({ ...defaultSettings, version: '3.2.1' })

    const user = {
      _id: new Types.ObjectId(),
      email: 'reviewer@example.invalid',
      access: { user: true, 'examine/expenseReport': true, 'book/travel': true },
      projects: { assigned: [second, missingAssigned, first, missingAssigned], supervised: [missingSupervised] }
    }
    const mixedUser = {
      _id: new Types.ObjectId(),
      email: 'mixed@example.invalid',
      projects: { assigned: [missingAssigned], supervised: [first, missingSupervised, second] }
    }
    const validUser = { _id: new Types.ObjectId(), email: 'valid@example.invalid', projects: { assigned: [], supervised: [second, first] } }
    const unassignedUser = { _id: new Types.ObjectId(), email: 'unassigned@example.invalid', projects: { supervised: [missingSupervised] } }
    await users.insertMany([user, mixedUser, validUser, unassignedUser])
    const selectedUsers = { _id: { $in: [user._id, mixedUser._id, validUser._id, unassignedUser._id] } }
    const expected = [
      { ...user, projects: { assigned: [second, first], supervised: [] } },
      { ...mixedUser, projects: { assigned: [], supervised: [first, second] } },
      validUser,
      { ...unassignedUser, projects: { supervised: [] } }
    ]

    await initDB()
    t.is((await settings.findOne())?.migrateFrom, '3.2.1')
    t.is((await settings.findOne())?.version, '3.2.2')
    await checkForMigrations()
    t.deepEqual(await users.find(selectedUsers).sort({ _id: 1 }).toArray(), expected)
    t.is((await settings.findOne())?.migrateFrom, undefined)

    await settings.updateOne({}, { $set: { migrateFrom: '3.2.1' } })
    await checkForMigrations()
    t.deepEqual(await users.find(selectedUsers).sort({ _id: 1 }).toArray(), expected)
    t.is((await settings.findOne())?.migrateFrom, undefined)
  } finally {
    axios.defaults.adapter = oldAdapter
    try {
      await mongoose.connection.dropDatabase()
    } finally {
      await mongoose.disconnect()
    }
  }
})

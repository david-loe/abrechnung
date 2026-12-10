import { model, Schema } from 'mongoose'

const schema = new Schema({
  grantor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  delegate: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  accepted: { type: Boolean, required: true, default: false }
})
schema.index({ grantor: 1, delegate: 1 }, { unique: true })

export default model('Delegation', schema)

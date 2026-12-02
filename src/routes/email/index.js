const crypto = require('crypto')
const { Router } = require('express')
const Joi = require('@hapi/joi')
const sentry = require('@sentry/node')
const templates = require('../../email-templates')
const { sendHtmlEmail } = require('services/email')
const { ResponseError } = require('utils/error')

const route = Router()

// Unlike /otp (which only ever mails a code to the address asking for it),
// this endpoint sends arbitrary content to arbitrary addresses, so it needs a
// shared secret — without one, anyone who finds the service could mail
// through our SendGrid account. Unset key = endpoint disabled.
function requireApiKey (req, res, next) {
  const expected = process.env.EMAIL_API_KEY
  if (!expected) {
    return res.status(503).json(new ResponseError('EMAIL_API_DISABLED', 'EMAIL_API_KEY is not configured'))
  }
  const given = req.get('x-api-key') || ''
  const a = Buffer.from(given)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json(new ResponseError('UNAUTHORIZED', 'Invalid API key'))
  }
  next()
}

const schema = Joi.object().keys({
  to: Joi.alternatives().try(
    Joi.string().email(),
    Joi.array().items(Joi.string().email()).min(1).max(50)
  ).required(),
  template: Joi.string().valid(...templates.names).required(),
  data: Joi.object().required()
})

// POST /email  { to, template, data }  →  204
route.post('/', requireApiKey, async (req, res) => {
  const { error } = schema.validate(req.body)
  if (error) {
    return res.status(400).json(new ResponseError('VALIDATION_ERROR', error.details[0].message))
  }

  let rendered
  try {
    rendered = templates.render(req.body.template, req.body.data)
  } catch (err) {
    return res.status(400).json(new ResponseError(err.code || 'TEMPLATE_ERROR', err.message))
  }

  try {
    await sendHtmlEmail({ to: req.body.to, ...rendered })
    res.sendStatus(204)
  } catch (err) {
    sentry.captureException(err)
    res.status(502).json(new ResponseError('EMAIL_API_ERROR', "Couldn't send the email"))
  }
})

module.exports = route

const otpRouter = require('./otp')
const emailRouter = require('./email')
const { Router } = require('express')
const route = Router()

route.use('/otp', otpRouter)
route.use('/email', emailRouter)

module.exports = route
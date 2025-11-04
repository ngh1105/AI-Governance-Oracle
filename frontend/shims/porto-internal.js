// Shim for `porto/internal` to satisfy @wagmi/connectors build in Webpack.
// It proxies zod/mini and adds encode/decode helpers expected by Porto.

const zodMini = require('zod/mini')

function encode(schema, value) {
  // Minimal passthrough: validate and return the same shape
  // Porto expects structured params; validation is sufficient for our usage.
  if (schema && typeof schema === 'object' && typeof schema.parse === 'function') {
    return schema.parse(value)
  }
  return value
}

function decode(schema, value) {
  // For our build purposes, just return the input after optional validation
  if (schema && typeof schema === 'object' && typeof schema.parse === 'function') {
    return schema.parse(value)
  }
  return value
}

// Merge helpers onto z namespace
const z = { ...zodMini, encode, decode }

module.exports = { z }


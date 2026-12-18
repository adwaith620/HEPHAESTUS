import pkg from '../package.json' with { type: 'json' }

export const version = pkg.version
export const repository = pkg.repository.replace(/^github:/, '')

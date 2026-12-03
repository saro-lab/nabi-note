import pkg from '../../../../nabi-npm/package.json'

export const NABI_VERSION: string = pkg.version

export const CDN_BUNDLE = `https://cdn.jsdelivr.net/npm/nabi-note@${NABI_VERSION}/dist/browser/nabi-note.min.js`
export const CDN_SHEET = `https://cdn.jsdelivr.net/npm/nabi-note@${NABI_VERSION}/dist/nabi.css`

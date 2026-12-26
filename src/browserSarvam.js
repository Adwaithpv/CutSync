// On static hosting, call Sarvam directly with the visitor's in-memory key.
// Reuse the same input validation, consent boundaries and response checks as Node.
export { sarvam as browserSarvam } from '../server/sarvam.mjs'

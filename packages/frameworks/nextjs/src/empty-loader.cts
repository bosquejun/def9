/** Replaces a module's admin screens in Next.js's own build, which never shows them. */
module.exports = function emptyModule() {
  return "export default undefined"
}

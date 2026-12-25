/** Returns true if the string contains an ASCII C0 control (0x00–0x1F) or DEL (0x7F). */
export function hasAsciiControlChar(value: string): boolean {
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

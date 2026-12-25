export function saveFile(file: File) {
  const href = URL.createObjectURL(file)
  Object.assign(document.createElement('a'), { href, download: file.name }).click()
  // Safari still reads the address shortly after the click.
  setTimeout(() => URL.revokeObjectURL(href), 10_000)
}

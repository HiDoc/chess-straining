/** Save a file in the way the browser or the desktop app offers. False when the user cancels. */
export async function saveJsonFile(data: string, fileName: string): Promise<boolean> {
  const win = window as Window & {
    require?: (name: string) => {
      ipcRenderer: { invoke: (channel: string, payload: unknown) => Promise<boolean> }
    }
    process?: { versions?: { electron?: string } }
  }
  if (win.process?.versions?.electron && win.require) {
    const { ipcRenderer } = win.require('electron')
    if (!(await ipcRenderer.invoke('save-repertoire', { data, fileName }))) return false
  } else {
    const picker = (
      window as Window & {
        showSaveFilePicker?: (options: unknown) => Promise<FileSystemFileHandle>
      }
    ).showSaveFilePicker
    if (picker) {
      try {
        const handle = await picker({
          suggestedName: fileName,
          types: [{ description: 'JSON File', accept: { 'application/json': ['.json'] } }],
        })
        const writable = await handle.createWritable()
        await writable.write(data)
        await writable.close()
      } catch (error) {
        if ((error as DOMException).name === 'AbortError') return false
        throw error
      }
    } else downloadJson(data, fileName)
  }
  return true
}

function downloadJson(data: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
  try {
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    link.click()
    link.remove()
  } finally {
    URL.revokeObjectURL(url)
  }
}

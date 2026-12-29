import {
  isRecord,
  readNamedRepertoire,
  readRepertoire,
  type NamedRepertoire,
  type RepertoireData,
} from './repertoireFormat'
import { saveJsonFile } from './saveJsonFile'

/** The repertoires in a file: one, named after the file, or all those of a backup. */
export async function readRepertoireFile(file: File): Promise<NamedRepertoire[]> {
  const value: unknown = JSON.parse(await file.text())
  if (isRecord(value) && Array.isArray(value.repertoires)) {
    return value.repertoires.map(readNamedRepertoire)
  }
  return [{ name: file.name.replace(/\.json$/i, ''), ...readRepertoire(value) }]
}

/** False when the user cancels. The file has the repertoire's name, which an import gives back. */
export function exportRepertoire(name: string, { white, black }: RepertoireData): Promise<boolean> {
  const fileName = `${name.replace(/[\\/:*?"<>|]/g, '-')}.json`
  return saveJsonFile(JSON.stringify({ white, black }, null, 2), fileName)
}

export function exportBackup(repertoires: NamedRepertoire[]): Promise<boolean> {
  const day = new Date().toISOString().slice(0, 10)
  return saveJsonFile(JSON.stringify({ repertoires }, null, 2), `chess-repertoires-${day}.json`)
}

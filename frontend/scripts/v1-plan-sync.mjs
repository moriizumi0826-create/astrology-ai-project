import { readFile, mkdir, writeFile } from "node:fs/promises"
import { weights, hash } from "../src/v1-plan-core.mjs"

const source = "C:/dev/占星術/The Celestial Atelier 運営方針/3機能の共通仮配点表.csv"
const folder = new URL("../public/v1-shared/", import.meta.url)
const dest = new URL("weights.csv", folder)
const bytes = await readFile(source)
await weights(bytes)
await mkdir(folder, {recursive:true})
try {
  await writeFile(dest, bytes, {flag:"wx"})
} catch (e) {
  if (e.code !== "EEXIST") throw e
}
if (!(await readFile(dest)).equals(bytes)) {
  throw Error("配備済みの共通CSVが正本と異なります。上書きせず停止しました。")
}
console.log("共通CSVと正本のバイト一致", bytes.length, hash)

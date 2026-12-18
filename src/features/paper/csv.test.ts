import { describe, expect, it } from "vitest"
import { toCsv } from "./csv"

describe("toCsv", () => {
  it("quotes cells with commas, quotes and newlines", () => {
    expect(toCsv(["a", "b"], [["x,y", 'say "hi"'], ["line\nbreak", null]])).toBe('a,b\r\n"x,y","say ""hi"""\r\n"line\nbreak",')
  })

  it("keeps negative numbers but neutralises formulas", () => {
    expect(toCsv(["v"], [[-1.5], ["-12"], ["=SUM(A1)"], ["@cmd"]])).toBe("v\r\n-1.5\r\n-12\r\n'=SUM(A1)\r\n'@cmd")
  })
})

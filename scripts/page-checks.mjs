// What the browser checks of the admin's screens have in common.
import assert from "node:assert/strict"

export const says = (page, text) =>
  page.until(`"${text}"`, () =>
    page.run((text) => document.body.innerText.includes(text), text)
  )
export const silent = (page, text) =>
  page.until(`"${text}" to go`, () =>
    page.run((text) => !document.body.innerText.includes(text), text)
  )

/** Waits for a page's data, since its heading can show before that. */
export const loaded = (page) =>
  page.until("the page to load", () =>
    page.run(() => !document.querySelector("main [role=status]"))
  )

export async function press(page, control) {
  await page.tabTo(control)
  await page.press("Enter")
}

/** Opens a dialog from the focused button, checks the safe choice, confirms. */
export async function confirm(page, keep, label) {
  await page.lands(`button "${keep}"`)
  await page.press("Tab")
  await page.lands(`button "${label}"`)
  await page.press("Enter")
}

/** Nothing may stick out at the side, or need scrolling to reach. */
export async function fits(page, where) {
  const outside = await page.run(() =>
    [...document.querySelectorAll("main, main *")]
      .filter((element) => {
        if (element.closest(".sr-only")) return false
        const { width, right } = element.getBoundingClientRect()
        const scrolls =
          getComputedStyle(element).overflowX === "auto" &&
          element.scrollWidth > element.clientWidth + 1
        return scrolls || (width > 0 && right > innerWidth + 1)
      })
      .map(({ localName, textContent }) => [
        localName,
        textContent.slice(0, 60),
      ])
  )
  assert.deepEqual(outside, [], `${where} doesn't fit`)
}

/** Every control has a name and shows on screen when it has focus. */
export async function checkControls(page, path) {
  for (const width of [1280, 390, 320]) {
    await page.resize(width)
    await page.go(path)
    await loaded(page)
    await fits(page, `${path} at ${width}px`)
    for (let steps = 0; steps < 80; steps++) {
      await page.press("Tab")
      const focus = await page.focused()
      if (!focus) break
      assert.ok(focus.name, `${path}: a ${focus.role} has no name`)
      assert.ok(focus.inView, `${path}: ${focus.name} is out of view`)
    }
  }
  await page.resize(1280)
}

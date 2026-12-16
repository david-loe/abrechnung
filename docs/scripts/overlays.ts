import { setTimeout as pause } from 'node:timers/promises'
import type { Locator, Page } from 'playwright'
import type { Action } from './schema.ts'

export async function highlight(locator: Locator, caption: string, type: Action['type']) {
  if (type !== 'expectURL') await locator.scrollIntoViewIfNeeded()
  await locator.evaluate(
    (element, { caption, type }) => {
      const readOnly = type === 'expectVisible'
      const range = document.createRange()
      range.selectNodeContents(element)
      const rect = readOnly && range.getBoundingClientRect().width ? range.getBoundingClientRect() : element.getBoundingClientRect()
      let overlay = document.getElementById('docs-overlay')
      if (!overlay) {
        overlay = document.createElement('div')
        overlay.id = 'docs-overlay'
        overlay.setAttribute('aria-hidden', 'true')
        overlay.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647'
        document.body.append(overlay)
      }
      const label = document.createElement('div')
      label.textContent = caption
      const edge = rect.top + rect.height / 2 > window.innerHeight / 2 ? 'top' : 'bottom'
      label.style.cssText = `position:absolute;${edge}:${edge === 'top' ? 30 : 145}px;left:50%;transform:translateX(-50%);width:max-content;max-width:85%;
      padding:18px 28px;background:#102338f5;color:white;font:600 26px/1.4 system-ui;
      border-left:8px solid #ff9d38;border-radius:12px;box-shadow:0 6px 24px #0003`
      if (type === 'expectURL') {
        overlay.replaceChildren(label)
        return
      }
      const frame = document.createElement('div')
      frame.style.cssText = `position:absolute;left:${rect.left - 5}px;top:${rect.top - 5}px;
      width:${rect.width + 10}px;height:${rect.height + 10}px;border:4px solid #e96300;
      border-radius:9px;box-shadow:0 0 0 2px white,0 0 0 8px #ff8a194d`
      if (readOnly) {
        overlay.replaceChildren(frame, label)
        return
      }
      const previous = overlay.querySelector('span')?.getBoundingClientRect()
      const cursor = document.createElement('span')
      cursor.style.cssText = `position:absolute;left:${rect.left + rect.width / 2}px;top:${rect.top + rect.height / 2}px;
      filter:drop-shadow(0 1px 2px #fff)`
      const arrow = document.createElement('div')
      arrow.style.cssText =
        'width:26px;height:34px;background:#102338;clip-path:polygon(0 0,95% 58%,55% 61%,80% 92%,60% 100%,34% 68%,0 95%)'
      cursor.append(arrow)
      const from = previous ? { left: previous.left, top: previous.top } : { left: window.innerWidth / 2, top: window.innerHeight / 2 }
      cursor.animate([{ left: `${from.left}px`, top: `${from.top}px` }, {}], { duration: 450, easing: 'ease-out' })
      if (type === 'click' || type === 'check') {
        const ring = document.createElement('div')
        ring.style.cssText = 'position:absolute;left:-18px;top:-18px;width:36px;height:36px;border-radius:50%;border:5px solid #e96300'
        ring.animate([{ transform: 'scale(0.3)' }, { transform: 'scale(1.7)', opacity: 0 }], { delay: 550, duration: 450, fill: 'both' })
        cursor.append(ring)
      }
      overlay.replaceChildren(frame, label, cursor)
    },
    { caption, type }
  )
  await pause(1100)
}

export async function clearHighlight(page: Page) {
  await page.evaluate(() => document.getElementById('docs-overlay')?.remove())
}

export async function finishClick(page: Page) {
  await page.evaluate(() => {
    const overlay = document.getElementById('docs-overlay')
    overlay?.firstElementChild?.remove()
    const cursor = overlay?.querySelector('span')
    if (cursor) cursor.style.visibility = 'hidden'
  })
}

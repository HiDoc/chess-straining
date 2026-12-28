/**
 * Runs inside the page, so it can use nothing from outside its own body.
 * Returns one finding per problem: { level, rule, kind, name, detail }.
 */
export function inspect({ width: windowWidth, control, text, layoutOnly }) {
  const findings = []
  const report = (level, rule, element, detail) =>
    findings.push({ level, rule, kind: kindOf(element), name: nameOf(element), detail })

  const kindOf = (element) =>
    element.classList.length ? `.${element.classList[0]}` : element.tagName.toLowerCase()
  const nameOf = (element) =>
    element === document.body
      ? ''
      : (
          element.getAttribute('aria-label') || element.textContent.trim().replace(/\s+/g, ' ')
        ).slice(0, 40)

  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  /** Any CSS color as [r, g, b, alpha]. */
  function rgba(color) {
    canvas.clearRect(0, 0, 1, 1)
    canvas.fillStyle = color
    canvas.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data
    return [r, g, b, a / 255]
  }
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3]))
  function luminance(color) {
    const [r, g, b] = color.map((value) => {
      const c = value / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  function contrast(a, b) {
    const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y)
    return (high + 0.05) / (low + 0.05)
  }
  /** The color painted behind an element, or null when an image makes it unknown. */
  function backdrop(element) {
    element.scrollIntoView({ block: 'center', inline: 'nearest' })
    const box = element.getBoundingClientRect()
    const painted = document.elementsFromPoint(box.x + box.width / 2, box.y + box.height / 2)
    const layers = []
    // An element that ignores the pointer is not in the list; everything listed is then behind it.
    for (const layer of painted.slice(Math.max(0, painted.indexOf(element)))) {
      const style = getComputedStyle(layer)
      if (style.backgroundImage !== 'none') return null
      const color = rgba(style.backgroundColor)
      layers.push(color)
      if (color[3] === 1) break
    }
    return layers.reduceRight((under, layer) => over(layer, under), [255, 255, 255])
  }

  const isShown = (element) =>
    element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
    element.getBoundingClientRect().width > 1
  const isDisabled = (element) => element.closest(':disabled, [aria-disabled="true"]') !== null
  // Behind an open dialog, nothing can be used.
  const root = document.querySelector('[aria-modal="true"]') ?? document.body
  const all = [...root.querySelectorAll('*')]

  // A checkbox inside a label is operated through the whole label.
  const controls = [
    ...new Set(
      all
        .filter((element) => element.matches('button, a[href], input, select, textarea'))
        .map(
          (element) =>
            element.closest('label:has(input:not([type="search"], [type="text"]))') ?? element,
        ),
    ),
  ].filter(isShown)

  // Layout: nothing cut off, nothing on top of something else.
  const pageWidth = document.documentElement.scrollWidth
  if (pageWidth > windowWidth + 1)
    report(
      'error',
      'layout',
      document.body,
      `page is ${pageWidth} px wide in a ${windowWidth} px window`,
    )
  for (const element of controls) {
    element.scrollIntoView({ block: 'center', inline: 'nearest' })
    const box = element.getBoundingClientRect()
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    const hit = document.elementFromPoint(x, y)
    if (!hit) report('error', 'layout', element, 'its center is outside the window')
    else if (!element.contains(hit) && !hit.contains(element))
      report('error', 'layout', element, `covered by ${kindOf(hit)}`)
  }
  const texts = all.filter(
    (element) =>
      isShown(element) &&
      !element.closest('svg') &&
      [...element.childNodes].some((node) => node.nodeType === 3 && node.data.trim()),
  )
  for (const element of texts)
    if (
      getComputedStyle(element).overflowX !== 'visible' &&
      element.scrollWidth > element.clientWidth + 1
    )
      report(
        'warning',
        'truncation',
        element,
        `shows ${element.clientWidth} of ${element.scrollWidth} px`,
      )
  if (layoutOnly) return findings

  for (const element of controls) {
    const { width, height } = element.getBoundingClientRect()
    const size = Math.min(width, height)
    const detail = `${Math.round(width)}x${Math.round(height)}`
    if (size < control.minimum - 0.5)
      report('error', 'control size', element, `${detail}, minimum ${control.minimum}`)
    else if (size < control.default - 0.5)
      report('warning', 'control size', element, `${detail}, recommended ${control.default}`)

    const input = element.matches('label') ? element.querySelector('input') : element
    const name =
      input.getAttribute('aria-label') ||
      input.getAttribute('aria-labelledby') ||
      input.title ||
      input.textContent.trim() ||
      [...(input.labels ?? [])].map((label) => label.textContent.trim()).join('')
    if (!name) report('error', 'label', element, 'has no name for VoiceOver')

    if (isDisabled(input)) continue
    const parts = [element, ...element.querySelectorAll('*')]
    const look = () =>
      parts
        .map((part) => {
          const { outlineStyle, outlineWidth, boxShadow, borderColor, backgroundColor } =
            getComputedStyle(part)
          return [
            outlineStyle === 'none' ? '' : outlineWidth,
            boxShadow,
            borderColor,
            backgroundColor,
          ].join()
        })
        .join('|')
    document.activeElement?.blur()
    const before = look()
    input.focus()
    if (document.activeElement === input && look() === before)
      report('error', 'keyboard', element, 'looks the same with and without keyboard focus')
    input.blur()
  }

  for (const element of texts) {
    const style = getComputedStyle(element)
    const size = parseFloat(style.fontSize)
    if (size < text.minimum - 0.05)
      report('error', 'text size', element, `${size.toFixed(1)}, minimum ${text.minimum}`)
    const behind = backdrop(element)
    if (!behind || isDisabled(element)) continue
    let opacity = 1
    for (let node = element; node; node = node.parentElement)
      opacity *= Number(getComputedStyle(node).opacity)
    const color = rgba(style.color)
    color[3] *= opacity
    const ratio = contrast(over(color, behind), behind)
    const needed = size >= 18 || Number(style.fontWeight) >= 700 ? 3 : 4.5
    if (ratio < needed)
      report('error', 'contrast', element, `${ratio.toFixed(2)}:1, needs ${needed}:1`)
  }

  const prominent = controls.filter((element) => {
    const own = rgba(getComputedStyle(element).backgroundColor)
    const behind = element.parentElement && backdrop(element.parentElement)
    return (
      element.matches('button') &&
      !isDisabled(element) &&
      own[3] === 1 &&
      behind &&
      contrast(own, behind) >= 3
    )
  })
  if (prominent.length > 2)
    report(
      'warning',
      'prominent buttons',
      document.body,
      `${prominent.length} at once: ${prominent.map(nameOf).join(', ')}`,
    )

  // The runner asks the browser for reduced motion, so whatever still moves ignores it.
  for (const element of all.filter(isShown)) {
    const style = getComputedStyle(element)
    const lasts = (value) => value.split(',').some((duration) => parseFloat(duration) > 0.01)
    const moves =
      /transform|all|top|left|width|height/.test(style.transitionProperty) &&
      lasts(style.transitionDuration)
    if (moves || (style.animationName !== 'none' && lasts(style.animationDuration)))
      report('warning', 'reduce motion', element, 'still moves when Reduce Motion is on')
  }
  return findings
}

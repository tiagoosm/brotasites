---
name: finishing-check
description: The last pass over a page before it is handed in, and the way to answer findings from the automatic checks. Use it after writing any HTML and CSS, and whenever a message brings a list of measured problems.
---

# Finishing check

The page will be measured in a real browser at 360, 390, 768, 1280 and 1920 pixels, then filled with difficult data. A page that fails goes back, so look for the usual causes first.

## Before handing in

1. **Width.** Nothing wider than the screen at 360: long words fit (the code shrinks a title whose longest word is wider than its column, so give titles a column with a real width), grid children can shrink, no fixed width above 100%.
2. **Difficult data.** Replace the name by one of 60 characters, the item list by 1 and by 24 items, a price by "A partir de R$ 1.250,00 por unidade", and take the photos away. The page still looks intended.
3. **Contrast.** 4.5 to 1 for text and 3 to 1 for large text and controls, over the lightest and darkest point of what is behind it. Text over a photo has a scrim under it.
4. **Touch.** Links and buttons at least 44 pixels tall, with space between them.
5. **Keyboard.** A visible focus ring on everything that can be used. The order in the HTML is the order on the screen.
6. **Structure.** One `h1`, levels in order, `main`, `header`, `footer`, lists as lists.
7. **Slots.** Every visible word comes from a slot. A slot that may be empty is wrapped so its frame disappears with it.
8. **Variables.** Colors and font families only through variables, so the client can change a color later.

## When findings arrive

Each finding says where it is, at which width and what was measured. Fix the cause, not the symptom: hiding the overflow hides the content. Change as little as possible, because what already passed is measured again. Do not redesign the page nor drop content to make a finding disappear. If two findings share a cause, one fix answers both. Hand in what the message asks for, in the format of the instructions.

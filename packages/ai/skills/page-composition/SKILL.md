---
name: page-composition
description: How to lay out a small business page from phone to wide screen - first screen, order and rhythm of sections, items with prices, photos and pages without photos. Use it whenever HTML and CSS for a page or a section are about to be written or a layout finding has to be fixed.
---

# Page composition

Most visitors arrive on a phone, standing up, wanting one of four things: what it is, how much, where, and how to call. The page answers those without a search.

## First screen

Name, what the business does and where, one action. All of it visible at 360 by 640 without scrolling. When there is a photo, it carries the screen and the words stay short. When there is none, type, color and space carry it: a big name set with care beats a drawn placeholder. Never leave a frame waiting for a photo that does not exist.

## Order and rhythm

Follow what a customer needs, not a template: a barber's prices come before the story; an events decorator's work comes before the prices. Change the shape from one section to the next: a dense list after an open image, a narrow column after a full band. Two neighbors with the same grid read as a template.

Vertical space says what belongs together. Inside a group keep it tight, between groups make it clearly larger. Set it with `clamp()`, so it shrinks on a phone.

A title goes above its content. Small labels above every title, numbers that count nothing and lines that separate nothing are noise: use them only when they tell the visitor something true.

## Items and prices

The list can have 1 item or 60. Draw it so both look intended: choose the layout from the number in the brief and make sure it survives another number. Rows align name and price on the same baseline. A long price goes under the name before the name breaks. An item with no photo beside items with photos must not leave a hole; an item with no price says what the data gives and nothing else.

When the client sorted the items, show each category once, as a title over its items, so someone who wants a drink does not read the burgers. The way to order sits in each item, next to the price, small and always in the same place: a visitor should never have to scroll back up to ask for what they just found.

Mixed photo sizes come from phones. Fix the frame's proportion and let the crop follow the subject.

## Wide and narrow

Start from 360 pixels and add columns when the content asks for them, not at fixed device names. Lines of text stay between 45 and 75 characters. More than two paragraphs in a row need company: a photo, a second column, a date or a phrase set larger. At 1920 the page needs a composition, not a stretched phone: keep a maximum measure for text and let images or color use the width.

Prefer grid and flex over absolute positions. When something must overlap, give it room at every width and never put it over text or a button. Give grid children `min-width: 0`, so a long word cannot push the page sideways.

## Motion

Movement is part of the design, on every page and generously: it is what makes a small business look cared for. Direct it like a scene, with the business as the reason. A grill can arrive with weight, a florist unfolds, a workshop slides in from the side, a bakery rises.

- **The first screen is the opening.** Title, photo and support each have their moment, within a second in all. The name, the action and the contact are readable at once.
- **Every section has a movement of its own.** Neighbors do not repeat: a list in cascade, then a band that opens, then a statement that lights up, then photos uncovered. The same rise from top to bottom reads as a template.
- **One or two big moments** on the page (a ribbon, a drawing that draws itself, a photo that opens with the scroll) and the rest supports them.
- **Everything that can be touched answers**: buttons press, cards lift, photos come closer. Fast, under a third of a second.
- Start fast and settle. Nothing bounces, blinks or makes the visitor wait to read. Prices, hours and contact enter simply.

The page is whole without any of it, and it stops under `prefers-reduced-motion`.

# E62 PR 1: starting points

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (inline, owner's choice). Steps use checkbox syntax.

**Goal:** the 3 directions of a round start from 3 personalities and 3 hero layouts, chosen among several options for each trade.

**Architecture:** `starting-points.ts` (engine) holds groups of categories, each with at least 3 trios of personalities; the round's seed picks one. The client's feelings come first and the trio only fills what is missing. The catalog opens existing hero layouts to more families; the engine and the composition check keep a hero from repeating in a round.

**Spec:** the owner's E62 prompt (2026-12-24) and `docs/design-references.md`, candidate 1.

## Global constraints

- New directions only: identities already stored never change.
- Hero content stays E58's (name, line, button); photos stay rectangular.
- The client's colors (E59), feelings, chips of a redo, AA and minimum distances keep their rules.
- No new dependency, migration, variable, form change or real AI call.

## Changed on the way (owner, 2026-12-24)

"não sei se gosto dessas formas geométricas aleatórias, por mim pode tirar tudo": new directions
draw no ornament, seal, pattern, zigzag or dripping edge, arched photo or generated piece. That
left the bento tile and the collage piece as empty shapes, so both heroes are retired instead of
opened, and feast is opened to every family in their place.

## Before (2026-12-24, engine alone, 427 categories, 2 names, round 0)

Directions 1 and 2 share the personality in 92% to 100% of the rounds with no feeling or one. A hero repeats in 34% to 100%, by family.

## Review focus

- Two feelings already in the trio: the third personality is still a third one.
- A redo with "Layout diferente": the client's ask wins over the no-repeat rule.
- A family and personality with no photo and only two heroes: the round still finds three.
- Regulated health: no trio brings `ousado`; only the client's own feeling does.
- The AI repeats a hero when another fits: refused, retried, then the engine.

## Tasks

- [x] 1. `packages/engine/test/starting-points.test.ts`: the goals over the 427 categories, 3 photo states and 0, 1 and 2 feelings. Watch it fail.
- [x] 2. `startingTrios(input): readonly Trio[]` in `packages/engine/src/starting-points.ts`; `directionPersonalities` uses it.
- [x] 3. Look at each hero in each new family (good, weak, no photo, long name; 360 and 1280 px), then open the ones that hold.
- [x] 4. No repeated hero: `drawDirections` and `composeDirections`.
- [x] 5. The trios reach the art director as suggestions; new prompt version.
- [x] 6. Docs, full checks, contact sheets for the owner. Wait for the owner's OK to merge.
